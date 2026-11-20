'use strict';
const test = require('node:test');
const assert = require('node:assert');
const db_ = require('../electron/db');

const fresh = () => db_.open(':memory:');
const names = (db, key) => db_.listCatalog(db, key).map((r) => r.name);
const insertGarment = (db, over = {}) => {
  const g = { type: 'Camiseta', color: 'Azul', cond: 'Bueno', ...over };
  const id = (t, n) => db.prepare(`SELECT id FROM ${t} WHERE name = ?`).get(n).id;
  return db
    .prepare('INSERT INTO garment(type_id, primary_color_id, condition_id) VALUES (?,?,?)')
    .run(id('garment_type', g.type), id('color', g.color), id('condition', g.cond));
};

test('migraciones: crea esquema, semilla y versión; reabrir no duplica', () => {
  const db = fresh();
  assert.strictEqual(db_.getMeta(db, 'schema_version'), '2');
  assert.ok(names(db, 'types').includes('Calcetines'));
  assert.ok(names(db, 'colors').includes('A rayas'));
  assert.strictEqual(db_.listCatalog(db, 'conditions').find((c) => c.name === 'Malo').usable, false);
  assert.ok(db_.listCatalog(db, 'subtypes').some((s) => s.name === 'Tobilleros'));
  const before = db_.listCatalog(db, 'types').length;
  const os = require('node:os'), path = require('node:path'), fs = require('node:fs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-'));
  const file = path.join(dir, 'x.db');
  db_.open(file).close();
  const again = db_.open(file);
  assert.strictEqual(db_.listCatalog(again, 'types').length, before);
  again.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('alta: nombre obligatorio, trimming y orden automático', () => {
  const db = fresh();
  assert.throws(() => db_.saveCatalogItem(db, 'seasons', { name: '  ' }), /Falta «Nombre»/);
  const id = db_.saveCatalogItem(db, 'seasons', { name: '  Monzón ' });
  const row = db_.listCatalog(db, 'seasons').find((r) => r.id === id);
  assert.strictEqual(row.name, 'Monzón');
  assert.strictEqual(row.sort, 6);
  assert.strictEqual(row.active, true);
});

test('nombre duplicado da mensaje claro', () => {
  const db = fresh();
  assert.throws(() => db_.saveCatalogItem(db, 'seasons', { name: 'Verano' }), /Ya existe/);
});

test('validaciones de enum, color, entero y referencia', () => {
  const db = fresh();
  assert.throws(() => db_.saveCatalogItem(db, 'types', { name: 'X', category: 'NOPE', sizeSystem: 'ONE' }), /no válido/);
  assert.throws(() => db_.saveCatalogItem(db, 'colors', { name: 'X', hex: 'rojo' }), /#rrggbb/);
  assert.throws(() => db_.saveCatalogItem(db, 'conditions', { name: 'X', rank: 'a' }), /entero/);
  assert.throws(() => db_.saveCatalogItem(db, 'subtypes', { name: 'X', typeId: 9999 }), /no existe/);
  assert.throws(() => db_.saveCatalogItem(db, 'nope', { name: 'X' }), /Catálogo no válido/);
  assert.throws(() => db_.listCatalog(db, '__proto__'), /Catálogo no válido/);
  assert.throws(() => db_.saveCatalogItem(db, 'seasons', { name: 'x'.repeat(61) }), /60 caracteres/);
});

test('edición y desactivación', () => {
  const db = fresh();
  const color = db_.listCatalog(db, 'colors').find((c) => c.name === 'Rosa');
  db_.saveCatalogItem(db, 'colors', { ...color, hex: '#FF99CC', active: false });
  const after = db_.listCatalog(db, 'colors').find((c) => c.id === color.id);
  assert.strictEqual(after.hex, '#ff99cc');
  assert.strictEqual(after.active, false);
  assert.throws(() => db_.saveCatalogItem(db, 'colors', { ...color, id: 99999 }), /ya no existe/);
});

test('borrado: libre si no se usa, bloqueado si está en uso', () => {
  const db = fresh();
  const id = db_.saveCatalogItem(db, 'seasons', { name: 'Temp' });
  db_.removeCatalogItem(db, 'seasons', id);
  assert.ok(!names(db, 'seasons').includes('Temp'));
  insertGarment(db);
  const type = db_.listCatalog(db, 'types').find((t) => t.name === 'Camiseta');
  assert.ok(type.inUse > 0);
  assert.throws(() => db_.removeCatalogItem(db, 'types', type.id), /en uso/);
  const azul = db_.listCatalog(db, 'colors').find((c) => c.name === 'Azul');
  assert.strictEqual(azul.inUse, 1);
  assert.throws(() => db_.removeCatalogItem(db, 'colors', azul.id), /en uso/);
  assert.throws(() => db_.removeCatalogItem(db, 'colors', 99999), /ya no existe/);
});

test('un tipo con subtipos no se puede borrar aunque no tenga prendas', () => {
  const db = fresh();
  const type = db_.listCatalog(db, 'types').find((t) => t.name === 'Camisa');
  assert.throws(() => db_.removeCatalogItem(db, 'types', type.id), /en uso/);
});

test('sistema de tallas bloqueado si hay prendas, editable si no', () => {
  const db = fresh();
  const type = db_.listCatalog(db, 'types').find((t) => t.name === 'Camiseta');
  const free = db_.listCatalog(db, 'types').find((t) => t.name === 'Camisa');
  db_.saveCatalogItem(db, 'types', { ...free, sizeSystem: 'ONE' });
  insertGarment(db);
  assert.throws(() => db_.saveCatalogItem(db, 'types', { ...type, sizeSystem: 'ONE' }), /Sistema de tallas/);
  db_.saveCatalogItem(db, 'types', { ...type, name: 'Camiseta básica' });
  assert.ok(names(db, 'types').includes('Camiseta básica'));
});

test('integridad: baja exige fecha; objetivo único por tipo/subtipo', () => {
  const db = fresh();
  const { lastInsertRowid } = insertGarment(db);
  assert.throws(() => db.prepare("UPDATE garment SET status = 'DISCARDED' WHERE id = ?").run(lastInsertRowid));
  db.prepare("UPDATE garment SET status = 'DISCARDED', discarded_on = '2026-11-10' WHERE id = ?").run(lastInsertRowid);
  const t = db.prepare("SELECT id FROM garment_type WHERE name = 'Camiseta'").get().id;
  db.prepare('INSERT INTO target(type_id, desired_qty) VALUES (?, 5)').run(t);
  assert.throws(() => db.prepare('INSERT INTO target(type_id, desired_qty) VALUES (?, 6)').run(t));
});
