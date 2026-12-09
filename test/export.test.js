'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const db_ = require('../electron/db');
const g_ = require('../electron/garments');
const { writeExport, readExport, buildExportDocument, TABLES } = require('../electron/export');
const { writeZip } = require('../electron/zip');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-exp-test-'));
const opened = [];
test.after(() => {
  opened.forEach((d) => d.close());
  fs.rmSync(root, { recursive: true, force: true });
});

const UUID = '00000001-0000-0000-0000-000000000000';

function install() {
  const dir = fs.mkdtempSync(path.join(root, 'i-'));
  const db = db_.open(path.join(dir, 'data.db'));
  opened.push(db);
  const id = (t, name) => db.prepare(`SELECT id FROM ${t} WHERE name = ?`).get(name).id;
  const gid = g_.saveGarment(db, {
    typeId: id('garment_type', 'Camiseta'), primaryColorId: id('color', 'Azul'), conditionId: id('condition', 'Bueno'),
    notes: 'prueba', seasonIds: [id('season', db.prepare('SELECT name FROM season').get().name)],
  });
  g_.addReview(db, gid, { reviewedOn: '2026-11-01', conditionId: id('condition', 'Usado'), notes: 'r' });
  db.prepare('INSERT INTO target(type_id, desired_qty) VALUES (?, 3)').run(id('garment_type', 'Camiseta'));
  db.prepare("INSERT INTO outfit(name) VALUES ('Salida')").run();
  db.prepare('INSERT INTO outfit_item(outfit_id, garment_id) VALUES (1, ?)').run(gid);
  fs.mkdirSync(path.join(dir, 'photos'));
  fs.writeFileSync(path.join(dir, 'photos', UUID + '.png'), Buffer.from('foto'));
  fs.writeFileSync(path.join(dir, 'photos', UUID + '-t.jpg'), Buffer.from('mini'));
  g_.setGarmentPhoto(db, gid, UUID + '.png');
  return { dir, db, gid };
}

test('exporta todas las tablas y fotos en un ZIP que se puede volver a leer', () => {
  const a = install();
  const dest = path.join(root, 'out', 'export.zip');
  const r = writeExport(a.db, a.dir, dest, { appVersion: '1.2.3' });
  assert.strictEqual(r.photos, 2);
  const doc = readExport(dest);
  assert.deepStrictEqual([doc.format, doc.formatVersion, doc.appVersion, doc.schemaVersion], ['clothes-management-export', 1, '1.2.3', 2]);
  assert.deepStrictEqual(Object.keys(doc.tables), TABLES);
  assert.strictEqual(doc.tables.garment.length, 1);
  assert.strictEqual(doc.tables.garment[0].photo_path, UUID + '.png');
  assert.strictEqual(doc.tables.review.length, 1);
  assert.strictEqual(doc.tables.target.length, 1);
  assert.strictEqual(doc.tables.outfit_item.length, 1);
  assert.ok(doc.tables.garment_type.length > 5, 'incluye los catálogos');
  assert.deepStrictEqual(doc.photos, [UUID + '-t.jpg', UUID + '.png']);
  assert.ok(!Number.isNaN(Date.parse(doc.exportedAt)));
});

test('las columnas de cada tabla son las del esquema (contrato con la PWA)', () => {
  const a = install();
  const doc = buildExportDocument(a.db, a.dir);
  for (const t of TABLES) {
    const cols = a.db.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name).sort();
    if (doc.tables[t].length) assert.deepStrictEqual(Object.keys(doc.tables[t][0]).sort(), cols, t);
  }
  assert.deepStrictEqual(Object.keys(doc.tables.garment[0]).includes('status'), true);
});

test('readExport rechaza ficheros que no son una exportación', () => {
  const bad = (name, entries) => {
    const f = path.join(root, name);
    writeZip(f, entries);
    return f;
  };
  assert.throws(() => readExport(bad('a.zip', [{ name: 'otra.txt', data: Buffer.from('x') }])), /no es una exportación/);
  assert.throws(() => readExport(bad('b.zip', [{ name: 'export.json', data: Buffer.from('{"format":"x"}') }])), /no reconocido/);
  const doc = buildExportDocument(install().db, root);
  doc.photos = ['00000002-0000-0000-0000-000000000000.png'];
  assert.throws(() => readExport(bad('c.zip', [{ name: 'export.json', data: Buffer.from(JSON.stringify(doc)) }])), /Falta la foto/);
  assert.throws(() => readExport(bad('d.zip', [
    { name: 'export.json', data: Buffer.from(JSON.stringify({ ...doc, photos: [] })) },
    { name: 'photos/../x.png', data: Buffer.from('x') },
  ])), /./);
});
