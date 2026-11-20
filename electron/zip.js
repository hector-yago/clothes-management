'use strict';
const fs = require('node:fs');
const zlib = require('node:zlib');

/**
 * ZIP mínimo (sin ZIP64, sin cifrado, métodos 0 y 8) para las copias de seguridad.
 * El lector es estricto porque el fichero puede venir de fuera: valida nombres, tamaños, CRC y límites.
 */
const SIG_LOCAL = 0x04034b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_EOCD = 0x06054b50;
const MAX_ENTRIES = 50000;
const MAX_ENTRY_BYTES = 1024 * 1024 * 1024;

function dosDateTime(d = new Date()) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((Math.max(d.getFullYear(), 1980) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

/** Nombre permitido: ruta relativa con `/`, sin `..`, sin unidades ni caracteres de control. */
function safeEntryName(name) {
  return (
    typeof name === 'string' && name.length > 0 && name.length <= 255 &&
    !name.startsWith('/') && !name.includes('\\') && !name.includes(':') && !/[\u0000-\u001f]/.test(name) &&
    name.split('/').every((p) => p !== '' && p !== '.' && p !== '..')
  );
}

/**
 * Escribe un ZIP. `entries`: [{ name, data: Buffer | () => Buffer, deflate?: boolean }].
 * Se escribe en `dest + '.partial'` y se renombra al terminar, para no dejar copias a medias.
 */
function writeZip(dest, entries) {
  if (entries.length > MAX_ENTRIES) throw new Error('Demasiados ficheros para la copia');
  const tmp = dest + '.partial';
  const fd = fs.openSync(tmp, 'w');
  try {
    const central = [];
    let offset = 0;
    const write = (buf) => {
      fs.writeSync(fd, buf);
      offset += buf.length;
    };
    const { time, date } = dosDateTime();
    for (const e of entries) {
      if (!safeEntryName(e.name)) throw new Error('Nombre de fichero no válido en la copia: ' + e.name);
      const raw = typeof e.data === 'function' ? e.data() : e.data;
      const crc = zlib.crc32(raw);
      const packed = e.deflate ? zlib.deflateRawSync(raw) : raw;
      const method = e.deflate ? 8 : 0;
      if (raw.length >= 0xffffffff || packed.length >= 0xffffffff || offset >= 0xffffffff) throw new Error('La copia supera los 4 GB');
      const name = Buffer.from(e.name, 'utf8');
      const local = Buffer.alloc(30);
      local.writeUInt32LE(SIG_LOCAL, 0);
      local.writeUInt16LE(20, 4);
      local.writeUInt16LE(0x0800, 6); // nombres en UTF-8
      local.writeUInt16LE(method, 8);
      local.writeUInt16LE(time, 10);
      local.writeUInt16LE(date, 12);
      local.writeUInt32LE(crc, 14);
      local.writeUInt32LE(packed.length, 18);
      local.writeUInt32LE(raw.length, 22);
      local.writeUInt16LE(name.length, 26);
      central.push({ name, method, crc, csize: packed.length, usize: raw.length, offset });
      write(local);
      write(name);
      write(packed);
    }
    const cdStart = offset;
    for (const c of central) {
      const h = Buffer.alloc(46);
      h.writeUInt32LE(SIG_CENTRAL, 0);
      h.writeUInt16LE(20, 4);
      h.writeUInt16LE(20, 6);
      h.writeUInt16LE(0x0800, 8);
      h.writeUInt16LE(c.method, 10);
      h.writeUInt16LE(time, 12);
      h.writeUInt16LE(date, 14);
      h.writeUInt32LE(c.crc, 16);
      h.writeUInt32LE(c.csize, 20);
      h.writeUInt32LE(c.usize, 24);
      h.writeUInt16LE(c.name.length, 28);
      h.writeUInt32LE(c.offset, 42);
      write(h);
      write(c.name);
    }
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(SIG_EOCD, 0);
    eocd.writeUInt16LE(central.length, 8);
    eocd.writeUInt16LE(central.length, 10);
    eocd.writeUInt32LE(offset - cdStart, 12);
    eocd.writeUInt32LE(cdStart, 16);
    write(eocd);
    fs.fsyncSync(fd);
  } catch (e) {
    fs.closeSync(fd);
    fs.rmSync(tmp, { force: true });
    throw e;
  }
  fs.closeSync(fd);
  fs.renameSync(tmp, dest);
}

const bad = () => new Error('El fichero no es una copia de seguridad válida (ZIP dañado)');

/** Lee y valida el directorio central. Devuelve [{ name, method, crc, csize, usize, offset }]. */
function listZip(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    if (size < 22) throw bad();
    const tailLen = Math.min(size, 22 + 0xffff);
    const tail = Buffer.alloc(tailLen);
    fs.readSync(fd, tail, 0, tailLen, size - tailLen);
    let p = tail.length - 22;
    while (p >= 0 && tail.readUInt32LE(p) !== SIG_EOCD) p--;
    if (p < 0) throw bad();
    const total = tail.readUInt16LE(p + 10);
    const cdSize = tail.readUInt32LE(p + 12);
    const cdOffset = tail.readUInt32LE(p + 16);
    if (tail.readUInt16LE(p + 4) !== 0 || tail.readUInt16LE(p + 6) !== 0 || tail.readUInt16LE(p + 8) !== total) throw bad();
    if (total === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) throw new Error('ZIP64 no soportado');
    if (total > MAX_ENTRIES || cdOffset + cdSize > size) throw bad();
    const cd = Buffer.alloc(cdSize);
    fs.readSync(fd, cd, 0, cdSize, cdOffset);
    const entries = [];
    const seen = new Set();
    let q = 0;
    for (let i = 0; i < total; i++) {
      if (q + 46 > cd.length || cd.readUInt32LE(q) !== SIG_CENTRAL) throw bad();
      const flags = cd.readUInt16LE(q + 8);
      const method = cd.readUInt16LE(q + 10);
      const crc = cd.readUInt32LE(q + 16);
      const csize = cd.readUInt32LE(q + 20);
      const usize = cd.readUInt32LE(q + 24);
      const nameLen = cd.readUInt16LE(q + 28);
      const extraLen = cd.readUInt16LE(q + 30);
      const commentLen = cd.readUInt16LE(q + 32);
      const offset = cd.readUInt32LE(q + 42);
      if (q + 46 + nameLen > cd.length) throw bad();
      const name = cd.toString('utf8', q + 46, q + 46 + nameLen);
      q += 46 + nameLen + extraLen + commentLen;
      if (name.endsWith('/') && usize === 0) continue; // entrada de carpeta: se ignora
      if (!safeEntryName(name)) throw new Error('La copia contiene un nombre de fichero no permitido');
      if (seen.has(name)) throw new Error('La copia contiene ficheros duplicados');
      seen.add(name);
      if (flags & 1) throw new Error('La copia está cifrada: no soportado');
      if (method !== 0 && method !== 8) throw new Error('Método de compresión no soportado');
      if (usize > MAX_ENTRY_BYTES || csize > size || offset + 30 > size) throw bad();
      entries.push({ name, method, crc, csize, usize, offset });
    }
    return entries;
  } finally {
    fs.closeSync(fd);
  }
}

/** Lee el contenido de una entrada comprobando tamaño y CRC (protege contra «zip bombs» y corrupción). */
function readEntry(file, entry) {
  const fd = fs.openSync(file, 'r');
  try {
    const local = Buffer.alloc(30);
    if (fs.readSync(fd, local, 0, 30, entry.offset) !== 30 || local.readUInt32LE(0) !== SIG_LOCAL) throw bad();
    const start = entry.offset + 30 + local.readUInt16LE(26) + local.readUInt16LE(28);
    const packed = Buffer.alloc(entry.csize);
    if (fs.readSync(fd, packed, 0, entry.csize, start) !== entry.csize) throw bad();
    let raw;
    try {
      raw = entry.method === 8 ? zlib.inflateRawSync(packed, { maxOutputLength: Math.max(entry.usize, 1) }) : packed;
    } catch {
      throw bad();
    }
    if (raw.length !== entry.usize || zlib.crc32(raw) !== entry.crc) throw new Error('La copia está dañada (suma de comprobación incorrecta)');
    return raw;
  } finally {
    fs.closeSync(fd);
  }
}

module.exports = { writeZip, listZip, readEntry, safeEntryName };
