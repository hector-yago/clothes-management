'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const db_ = require('../electron/db');
const g_ = require('../electron/garments');
const { createBackup, inspectBackup, restoreBackup, verifyDatabase } = require('../electron/backup');
const { writeZip } = require('../electron/zip');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-bk-test-'));
test.after(() => fs.rmSync(root, { recursive: true, force: true }));
let n = 0;
const newDir = () => fs.mkdirSync(path.join(root, 'd' + n++), { recursive: true }) && path.join(root, 'd' + (n - 1));

const UUID = (k) => `0000000${k}-0000-0000-0000-000000000000`;

/** Una «instalación» con su BD y fotos, y una conexión gestionable como hace main.js. */
function install(label, photoCount) {
  const dir = newDir();
  const file = path.join(dir, 'data.db');
  const conn = { db: db_.open(file), opens: 0 };
  const id = (t, name) => conn.db.prepare(`SELECT id FROM ${t} WHERE name = ?`).get(name).id;
  const gid = g_.saveGarment(conn.db, {
    typeId: id('garment_type', 'Camiseta'), primaryColorId: id('color', 'Azul'), conditionId: id('condition', 'Bueno'),
    notes: label, seasonIds: [],
  });
  fs.mkdirSync(path.join(dir, 'photos'));
  for (let k = 0; k < photoCount; k++) {
    fs.writeFileSync(path.join(dir, 'photos', UUID(k) + '.png'), Buffer.from(label + k));
    fs.writeFileSync(path.join(dir, 'photos', UUID(k) + '-t.jpg'), Buffer.from('t' + label + k));
  }
  return {
    dir, file, gid, conn,
    close: () => conn.db.close(),
    open: () => { conn.opens++; conn.db = db_.open(file); },
    notes: () => conn.db.prepare('SELECT notes FROM garment').all().map((r) => r.notes),
    photos: () => fs.readdirSync(path.join(dir, 'photos')).sort(),
  };
}

test('copia y restauración: los datos y las fotos pasan de una instalación a otra', () => {
  const a = install('origen', 2);
  const zip = path.join(newDir(), 'copia.zip');
  const r = createBackup(a.conn.db, a.dir, zip, { appVersion: '9.9.9' });
  assert.strictEqual(r.photos, 4); // 2 fotos + 2 miniaturas
  assert.ok(r.bytes > 0);
  const { info } = inspectBackup(zip);
  assert.deepStrictEqual([info.app, info.appVersion, info.schemaVersion, info.photos], ['clothes-management', '9.9.9', 2, 4]);

  const b = install('destino', 1);
  const res = restoreBackup({ zipPath: zip, dataDir: b.dir, db: b.conn.db, close: b.close, open: b.open });
  assert.deepStrictEqual(b.notes(), ['origen']);
  assert.deepStrictEqual(b.photos(), [UUID(0) + '-t.jpg', UUID(0) + '.png', UUID(1) + '-t.jpg', UUID(1) + '.png']);
  assert.strictEqual(fs.readFileSync(path.join(b.dir, 'photos', UUID(1) + '.png'), 'utf8'), 'origen1');
  assert.strictEqual(res.info.photos, 4);
  // no quedan temporales ni carpetas «previo»
  assert.deepStrictEqual(fs.readdirSync(b.dir).filter((x) => x.startsWith('.')), []);
  // la copia automática previa contiene los datos que había antes
  assert.ok(fs.existsSync(res.safetyCopy));
  const c = install('vacia', 0);
  const again = restoreBackup({ zipPath: res.safetyCopy, dataDir: c.dir, db: c.conn.db, close: c.close, open: c.open });
  assert.deepStrictEqual(c.notes(), ['destino']);
  assert.ok(again.safetyCopy);
  a.close(); b.conn.db.close(); c.conn.db.close();
});

test('la copia es una instantánea coherente aunque la BD esté en uso (WAL)', () => {
  const a = install('wal', 0);
  const id = a.conn.db.prepare("SELECT id FROM color WHERE name = 'Rojo'").get().id;
  g_.saveGarment(a.conn.db, { typeId: 1, primaryColorId: id, conditionId: 1, notes: 'reciente', seasonIds: [] });
  const zip = path.join(newDir(), 'wal.zip');
  createBackup(a.conn.db, a.dir, zip);
  const b = install('x', 0);
  restoreBackup({ zipPath: zip, dataDir: b.dir, db: b.conn.db, close: b.close, open: b.open });
  assert.deepStrictEqual(b.notes().sort(), ['reciente', 'wal']);
  a.close(); b.conn.db.close();
});

test('ficheros que no son copias válidas se rechazan sin tocar los datos', () => {
  const b = install('intacto', 1);
  const d = newDir();
  const attempt = (zip, re) => {
    assert.throws(() => restoreBackup({ zipPath: zip, dataDir: b.dir, db: b.conn.db, close: b.close, open: b.open }), re);
    assert.deepStrictEqual(b.notes(), ['intacto']);
    assert.strictEqual(b.conn.opens, 0, 'no se cerró ni reabrió la BD');
    assert.deepStrictEqual(fs.readdirSync(b.dir).filter((x) => x.startsWith('.')), []);
  };
  const plain = path.join(d, 'no.zip');
  fs.writeFileSync(plain, 'texto cualquiera que no es un zip, pero suficientemente largo');
  attempt(plain, /ZIP dañado/);

  const mk = (name, entries) => { const p = path.join(d, name); writeZip(p, entries); return p; };
  const info = (o = {}) => ({ name: 'backup-info.json', data: Buffer.from(JSON.stringify({ app: 'clothes-management', format: 1, ...o })) });
  attempt(mk('sin-info.zip', [{ name: 'data.db', data: Buffer.from('x') }]), /no es una copia/);
  attempt(mk('sin-db.zip', [info()]), /no es una copia/);
  attempt(mk('ajena.zip', [info({ app: 'otra' }), { name: 'data.db', data: Buffer.from('x') }]), /no es una copia/);
  attempt(mk('formato.zip', [info({ format: 99 }), { name: 'data.db', data: Buffer.from('x') }]), /no es una copia/);
  attempt(mk('info-mala.zip', [{ name: 'backup-info.json', data: Buffer.from('{no json') }, { name: 'data.db', data: Buffer.from('x') }]), /no es una copia/);
  attempt(mk('extra.zip', [info(), { name: 'data.db', data: Buffer.from('x') }, { name: 'evil.exe', data: Buffer.from('x') }]), /no reconocidos/);
  attempt(mk('foto-rara.zip', [info(), { name: 'data.db', data: Buffer.from('x') }, { name: 'photos/../../x.png', data: Buffer.from('x') }].slice(0, 2).concat([{ name: 'photos/nombre.png', data: Buffer.from('x') }])), /no reconocidos/);
  attempt(mk('db-falsa.zip', [info(), { name: 'data.db', data: Buffer.from('esto no es sqlite') }]), /dañada o no es de Armario/);
  b.conn.db.close();
});

test('verifyDatabase: BD ajena, vacía, corrupta o de versión futura', () => {
  const d = newDir();
  const ajena = path.join(d, 'ajena.db');
  const x = new DatabaseSync(ajena);
  x.exec('CREATE TABLE otra (a INTEGER)');
  x.close();
  assert.throws(() => verifyDatabase(ajena), /dañada o no es de Armario/);
  assert.throws(() => verifyDatabase(path.join(d, 'noexiste.db')), /dañada o no es de Armario/);

  const futura = install('futura', 0);
  db_.setMeta(futura.conn.db, 'schema_version', 999);
  futura.conn.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  futura.close();
  assert.throws(() => verifyDatabase(futura.file), /versión más reciente/);

  const ok = install('ok', 0);
  ok.close();
  verifyDatabase(ok.file);

  const corrupta = path.join(d, 'corrupta.db');
  const buf = fs.readFileSync(ok.file);
  buf.fill(0xff, 100, 4000);
  fs.writeFileSync(corrupta, buf);
  assert.throws(() => verifyDatabase(corrupta), /dañada o no es de Armario/);
});

test('copia de una versión futura: se rechaza antes de cerrar nada', () => {
  const f = install('futura2', 0);
  db_.setMeta(f.conn.db, 'schema_version', 999);
  const zip = path.join(newDir(), 'f.zip');
  createBackup(f.conn.db, f.dir, zip);
  const b = install('actual', 0);
  assert.throws(() => restoreBackup({ zipPath: zip, dataDir: b.dir, db: b.conn.db, close: b.close, open: b.open }), /actualiza Armario/);
  assert.strictEqual(b.conn.opens, 0);
  assert.deepStrictEqual(b.notes(), ['actual']);
  f.close(); b.conn.db.close();
});

test('si falla al reabrir, vuelven los datos y las fotos originales', () => {
  const a = install('buena', 1);
  const zip = path.join(newDir(), 'ok.zip');
  createBackup(a.conn.db, a.dir, zip);
  const b = install('mia', 2);
  let calls = 0;
  const flaky = () => { calls++; if (calls === 1) throw new Error('disco lleno'); b.open(); };
  assert.throws(() => restoreBackup({ zipPath: zip, dataDir: b.dir, db: b.conn.db, close: b.close, open: flaky }), /se han conservado tus datos actuales \(disco lleno\)/);
  assert.strictEqual(calls, 2);
  assert.deepStrictEqual(b.notes(), ['mia']);
  assert.strictEqual(b.photos().length, 4);
  assert.strictEqual(fs.readFileSync(path.join(b.dir, 'photos', UUID(1) + '.png'), 'utf8'), 'mia1');
  assert.deepStrictEqual(fs.readdirSync(b.dir).filter((x) => x.startsWith('.')), []);
  a.close(); b.conn.db.close();
});

test('solo se conservan las últimas 5 copias automáticas', () => {
  const a = install('a', 0);
  const zip = path.join(newDir(), 'a.zip');
  createBackup(a.conn.db, a.dir, zip);
  const b = install('b', 0);
  const bk = path.join(b.dir, 'backups');
  fs.mkdirSync(bk);
  for (let k = 1; k <= 6; k++) fs.writeFileSync(path.join(bk, `antes-de-restaurar-2020010100000${k}.zip`), 'x');
  fs.writeFileSync(path.join(bk, 'mia.zip'), 'no tocar');
  restoreBackup({ zipPath: zip, dataDir: b.dir, db: b.conn.db, close: b.close, open: b.open });
  const left = fs.readdirSync(bk);
  assert.strictEqual(left.filter((x) => x.startsWith('antes-de-restaurar')).length, 5);
  assert.ok(left.includes('mia.zip'));
  assert.ok(!left.includes('antes-de-restaurar-20200101000001.zip'));
  a.close(); b.conn.db.close();
});

test('copia sin fotos (instalación sin carpeta photos)', () => {
  const a = install('sinfotos', 0);
  fs.rmSync(path.join(a.dir, 'photos'), { recursive: true });
  const zip = path.join(newDir(), 'sf.zip');
  assert.strictEqual(createBackup(a.conn.db, a.dir, zip).photos, 0);
  const b = install('b', 1);
  restoreBackup({ zipPath: zip, dataDir: b.dir, db: b.conn.db, close: b.close, open: b.open });
  assert.deepStrictEqual(b.photos(), []);
  assert.deepStrictEqual(b.notes(), ['sinfotos']);
  a.close(); b.conn.db.close();
});
