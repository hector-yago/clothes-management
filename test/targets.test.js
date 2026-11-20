'use strict';
const test = require('node:test');
const assert = require('node:assert');
const db_ = require('../electron/db');
const g_ = require('../electron/garments');
const t_ = require('../electron/targets');

const fresh = () => db_.open(':memory:');
const id = (db, table, name, extra = '') => db.prepare(`SELECT id FROM ${table} WHERE name = ? ${extra}`).get(name).id;

function garment(db, { type = 'Camiseta', subtype = null, cond = 'Bueno' } = {}) {
  const typeId = id(db, 'garment_type', type);
  const sizeSystem = db.prepare('SELECT size_system FROM garment_type WHERE id = ?').get(typeId).size_system;
  return g_.saveGarment(db, {
    typeId,
    subtypeId: subtype ? id(db, 'garment_subtype', subtype, `AND type_id = ${typeId}`) : null,
    primaryColorId: id(db, 'color', 'Azul'),
    sizeId: db.prepare('SELECT id FROM size WHERE size_system = ? ORDER BY sort LIMIT 1').get(sizeSystem).id,
    conditionId: id(db, 'condition', cond),
    seasonIds: [],
  });
}
const target = (db, type, qty, subtype = null) =>
  t_.addTarget(db, {
    typeId: id(db, 'garment_type', type),
    subtypeId: subtype ? id(db, 'garment_subtype', subtype, `AND type_id = (SELECT id FROM garment_type WHERE name = '${type}')`) : null,
    desiredQty: qty,
  });
const row = (db, type, subtype = null) => t_.listTargets(db).find((r) => r.typeName === type && r.subtypeName === subtype);

test('«tengo» cuenta solo activas y utilizables; las de mal estado se informan aparte', () => {
  const db = fresh();
  target(db, 'Camiseta', 5);
  garment(db); garment(db); garment(db, { cond: 'Usado' });
  garment(db, { cond: 'Malo' });
  const baja = garment(db);
  g_.discardGarment(db, baja, { discardedOn: '2026-01-01', reasonId: id(db, 'disposal_reason', 'Desgaste') });
  garment(db, { type: 'Zapatos' });
  const r = row(db, 'Camiseta');
  assert.deepStrictEqual([r.desiredQty, r.have, r.unusable, r.missing], [5, 3, 1, 2]);
});

test('faltan nunca es negativo si hay de sobra', () => {
  const db = fresh();
  target(db, 'Vaquero', 1);
  garment(db, { type: 'Vaquero' }); garment(db, { type: 'Vaquero' });
  const r = row(db, 'Vaquero');
  assert.deepStrictEqual([r.have, r.missing], [2, 0]);
});

test('objetivo de subtipo cuenta solo ese subtipo; el de tipo cuenta todos', () => {
  const db = fresh();
  target(db, 'Calcetines', 10);
  target(db, 'Calcetines', 6, 'Tobilleros');
  garment(db, { type: 'Calcetines', subtype: 'Tobilleros' });
  garment(db, { type: 'Calcetines', subtype: 'Largos' });
  garment(db, { type: 'Calcetines' });
  assert.strictEqual(row(db, 'Calcetines').have, 3);
  assert.strictEqual(row(db, 'Calcetines', 'Tobilleros').have, 1);
  const list = t_.listTargets(db);
  assert.deepStrictEqual(list.map((r) => r.subtypeName), [null, 'Tobilleros']);
});

test('cambiar de estado una prenda a «Malo» reduce lo que tengo', () => {
  const db = fresh();
  target(db, 'Camiseta', 2);
  const g = garment(db);
  assert.strictEqual(row(db, 'Camiseta').have, 1);
  g_.addReview(db, g, { reviewedOn: '2026-05-01', conditionId: id(db, 'condition', 'Malo') });
  const r = row(db, 'Camiseta');
  assert.deepStrictEqual([r.have, r.unusable, r.missing], [0, 1, 2]);
});

test('validaciones de alta', () => {
  const db = fresh();
  const camiseta = id(db, 'garment_type', 'Camiseta');
  assert.throws(() => t_.addTarget(db, null), /Datos no válidos/);
  assert.throws(() => t_.addTarget(db, { typeId: 9999, desiredQty: 1 }), /«Tipo» no existe/);
  assert.throws(() => t_.addTarget(db, { typeId: camiseta, subtypeId: 9999, desiredQty: 1 }), /«Subtipo» no existe/);
  assert.throws(() => t_.addTarget(db, { typeId: camiseta, subtypeId: id(db, 'garment_subtype', 'Recto'), desiredQty: 1 }), /no corresponde/);
  for (const bad of [-1, 1.5, 1000, 'a', '', null]) {
    assert.throws(() => t_.addTarget(db, { typeId: camiseta, desiredQty: bad }), /entero entre 0 y 999/);
  }
  target(db, 'Camiseta', 3);
  assert.throws(() => target(db, 'Camiseta', 4), /Ya hay un objetivo/);
  target(db, 'Camiseta', 2, 'Polo'); // otro subtipo sí
  assert.throws(() => target(db, 'Camiseta', 2, 'Polo'), /Ya hay un objetivo/);
});

test('tipos y subtipos desactivados no admiten objetivos nuevos', () => {
  const db = fresh();
  const type = db_.listCatalog(db, 'types').find((t) => t.name === 'Camisa');
  const sub = db_.listCatalog(db, 'subtypes').find((s) => s.typeId === id(db, 'garment_type', 'Camiseta') && s.name === 'Polo');
  db_.saveCatalogItem(db, 'subtypes', { ...sub, active: false });
  assert.throws(() => target(db, 'Camiseta', 1, 'Polo'), /desactivado/);
  db_.saveCatalogItem(db, 'types', { ...type, active: false });
  assert.throws(() => target(db, 'Camisa', 1), /desactivado/);
});

test('modificar y borrar', () => {
  const db = fresh();
  const t = target(db, 'Jersey', 3);
  t_.setTargetQty(db, t, 0);
  assert.strictEqual(row(db, 'Jersey').desiredQty, 0);
  assert.strictEqual(row(db, 'Jersey').missing, 0);
  assert.throws(() => t_.setTargetQty(db, t, -2), /entero/);
  assert.throws(() => t_.setTargetQty(db, 9999, 1), /ya no existe/);
  t_.removeTarget(db, t);
  assert.strictEqual(t_.listTargets(db).length, 0);
  assert.throws(() => t_.removeTarget(db, t), /ya no existe/);
});

test('un tipo con objetivo no se puede borrar del catálogo', () => {
  const db = fresh();
  const t = db.prepare("INSERT INTO garment_type(name, category, size_system) VALUES ('Bufanda lana','ACCESSORY','ONE')").run().lastInsertRowid;
  db.prepare('INSERT INTO target(type_id, desired_qty) VALUES (?, 2)').run(t);
  assert.throws(() => db_.removeCatalogItem(db, 'types', Number(t)), /en uso/);
});

test('CSV de la lista de compra: solo lo que falta, escapado y a prueba de fórmulas', () => {
  const rows = [
    { typeName: 'Camiseta', subtypeName: null, desiredQty: 5, have: 3, missing: 2 },
    { typeName: 'Vaquero', subtypeName: 'Recto', desiredQty: 1, have: 1, missing: 0 },
    { typeName: '=SUMA(1;1)', subtypeName: 'dice "hola"\nlinea', desiredQty: 2, have: 0, missing: 2 },
  ];
  const csv = t_.shoppingCsv(rows);
  assert.ok(csv.startsWith('﻿"Tipo";"Subtipo";"Objetivo";"Tengo";"Faltan"\r\n'));
  const lines = csv.split('\r\n');
  assert.strictEqual(lines.length, 3);
  assert.strictEqual(lines[1], '"Camiseta";"";"5";"3";"2"');
  assert.strictEqual(lines[2], `"'=SUMA(1;1)";"dice ""hola"" linea";"2";"0";"2"`);
});
