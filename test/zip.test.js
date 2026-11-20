'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { writeZip, listZip, readEntry, safeEntryName } = require('../electron/zip');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-zip-'));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const f = (n) => path.join(dir, n);
const text = 'Camiseta azul\n'.repeat(200);

function sample(name = 'a.zip') {
  const file = f(name);
  writeZip(file, [
    { name: 'data.db', data: Buffer.from(text), deflate: true },
    { name: 'photos/x.png', data: Buffer.from([1, 2, 3, 4, 5]) },
    { name: 'vacío.txt', data: Buffer.alloc(0) },
  ]);
  return file;
}

test('ida y vuelta: store, deflate y fichero vacío; nombres en UTF-8', () => {
  const file = sample();
  const list = listZip(file);
  assert.deepStrictEqual(list.map((e) => e.name), ['data.db', 'photos/x.png', 'vacío.txt']);
  assert.strictEqual(list[0].method, 8);
  assert.ok(list[0].csize < list[0].usize);
  assert.strictEqual(list[1].method, 0);
  assert.strictEqual(readEntry(file, list[0]).toString(), text);
  assert.deepStrictEqual([...readEntry(file, list[1])], [1, 2, 3, 4, 5]);
  assert.strictEqual(readEntry(file, list[2]).length, 0);
  assert.ok(!fs.existsSync(file + '.partial'), 'no deja el temporal');
});

const WIN_TAR = path.join(process.env.SystemRoot || 'C:\Windows', 'System32', 'tar.exe');
test('lo que escribimos lo entiende un lector ZIP estándar (tar.exe de Windows)', { skip: !fs.existsSync(WIN_TAR) }, () => {
  const { execFileSync } = require('node:child_process');
  const out = f('extraido');
  fs.mkdirSync(out);
  execFileSync(WIN_TAR, ['-xf', sample('std.zip'), '-C', out]);
  assert.strictEqual(fs.readFileSync(path.join(out, 'data.db'), 'utf8'), text);
  assert.deepStrictEqual([...fs.readFileSync(path.join(out, 'photos', 'x.png'))], [1, 2, 3, 4, 5]);
});

test('el escritor rechaza nombres peligrosos y no deja restos', () => {
  for (const name of ['../x', '/abs', 'a\\b', 'C:/x', 'a//b', './a', '', 'a/../b', 'x\u0000y']) {
    assert.throws(() => writeZip(f('mal.zip'), [{ name, data: Buffer.from('x') }]), /no válido/);
    assert.ok(!fs.existsSync(f('mal.zip')) && !fs.existsSync(f('mal.zip.partial')));
  }
  assert.ok(safeEntryName('photos/a.jpg'));
});

test('detecta CRC erróneo por corrupción de datos', () => {
  const file = sample('crc.zip');
  const entries = listZip(file);
  const buf = fs.readFileSync(file);
  // photos/x.png está sin comprimir: se altera un byte de su contenido
  const local = entries[1].offset + 30 + Buffer.byteLength('photos/x.png');
  buf[local] ^= 0xff;
  fs.writeFileSync(file, buf);
  assert.throws(() => readEntry(file, listZip(file)[1]), /suma de comprobación/);
});

test('rechaza ficheros que no son ZIP, truncados o vacíos', () => {
  fs.writeFileSync(f('no.zip'), 'esto no es un zip, solo texto de relleno largo');
  assert.throws(() => listZip(f('no.zip')), /ZIP dañado/);
  fs.writeFileSync(f('corto.zip'), 'PK');
  assert.throws(() => listZip(f('corto.zip')), /ZIP dañado/);
  const full = fs.readFileSync(sample('t.zip'));
  fs.writeFileSync(f('trunc.zip'), full.subarray(0, full.length - 30));
  assert.throws(() => listZip(f('trunc.zip')), /ZIP dañado/);
});

function patched(name, edit) {
  const buf = fs.readFileSync(sample(name));
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const cd = buf.readUInt32LE(eocd + 16);
  edit(buf, cd, eocd);
  fs.writeFileSync(f(name), buf);
  return f(name);
}

test('rechaza cifrado, métodos raros y ZIP64', () => {
  assert.throws(() => listZip(patched('enc.zip', (b, cd) => b.writeUInt16LE(b.readUInt16LE(cd + 8) | 1, cd + 8))), /cifrada/);
  assert.throws(() => listZip(patched('met.zip', (b, cd) => b.writeUInt16LE(9, cd + 10))), /Método/);
  assert.throws(() => listZip(patched('z64.zip', (b, cd, e) => b.writeUInt32LE(0xffffffff, e + 16))), /ZIP64/);
});

test('rechaza nombres con recorrido de ruta escritos a mano en el directorio central', () => {
  // «a.txt» -> «../x»: mismos 5 bytes de longitud no coinciden, así que se construye uno con el mismo tamaño
  const file = f('slip.zip');
  writeZip(file, [{ name: 'abc', data: Buffer.from('x') }]);
  const buf = fs.readFileSync(file);
  const cd = buf.readUInt32LE(buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])) + 16);
  buf.write('../', cd + 46, 'utf8');
  fs.writeFileSync(file, buf);
  assert.throws(() => listZip(file), /no permitido/);
});

test('rechaza duplicados', () => {
  const file = f('dup.zip');
  writeZip(file, [{ name: 'a.txt', data: Buffer.from('1') }, { name: 'b.txt', data: Buffer.from('2') }]);
  const buf = fs.readFileSync(file);
  const cd = buf.readUInt32LE(buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])) + 16);
  const second = cd + 46 + 5;
  buf.write('a.txt', second + 46, 'utf8');
  fs.writeFileSync(file, buf);
  assert.throws(() => listZip(file), /duplicados/);
});

test('«zip bomb»: el tamaño declarado limita lo que se descomprime', () => {
  const file = f('bomb.zip');
  writeZip(file, [{ name: 'big.bin', data: Buffer.alloc(100000, 7), deflate: true }]);
  const buf = fs.readFileSync(file);
  const cd = buf.readUInt32LE(buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])) + 16);
  buf.writeUInt32LE(10, cd + 24); // declara 10 bytes
  fs.writeFileSync(file, buf);
  assert.throws(() => readEntry(file, listZip(file)[0]), /ZIP dañado/);
});

test('las entradas de carpeta se ignoran', () => {
  const file = f('dir.zip');
  writeZip(file, [{ name: 'photos_', data: Buffer.alloc(0) }, { name: 'a.txt', data: Buffer.from('1') }]);
  const buf = fs.readFileSync(file);
  const cd = buf.readUInt32LE(buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])) + 16);
  buf.write('photos/', cd + 46, 'utf8'); // el escritor no admite «/» final: se parchea para simular otro compresor
  fs.writeFileSync(file, buf);
  assert.deepStrictEqual(listZip(file).map((e) => e.name), ['a.txt']);
});

test('un ZIP generado con deflate estándar de zlib también se lee', () => {
  const file = f('zl.zip');
  const raw = Buffer.from('hola '.repeat(500));
  writeZip(file, [{ name: 'h.txt', data: raw, deflate: true }]);
  assert.ok(zlib.inflateRawSync(fs.readFileSync(file).subarray(30 + 5, 30 + 5 + listZip(file)[0].csize)).equals(raw));
});
