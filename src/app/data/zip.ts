/**
 * ZIP mínimo para las copias de seguridad, en memoria (sin ZIP64 ni cifrado; métodos 0 y 8).
 * El lector es estricto porque el fichero viene de fuera: valida nombres, tamaños, CRC y límites.
 * Compresión con CompressionStream('deflate-raw'); si el navegador no la tiene, se guarda sin comprimir.
 */
const SIG_LOCAL = 0x04034b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_EOCD = 0x06054b50;
export const MAX_ENTRIES = 50000;
export const MAX_ENTRY_BYTES = 100 * 1024 * 1024;
export const MAX_ZIP_BYTES = 1024 * 1024 * 1024;

export interface ZipEntry { name: string; method: number; crc: number; csize: number; usize: number; offset: number }
export interface ZipInput { name: string; data: Uint8Array; deflate?: boolean }

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Nombre permitido: ruta relativa con `/`, sin `..`, sin unidades ni caracteres de control. */
export function safeEntryName(name: unknown): name is string {
  return (
    typeof name === 'string' && name.length > 0 && name.length <= 255 &&
    !name.startsWith('/') && !name.includes('\\') && !name.includes(':') && !/[\u0000-\u001f]/.test(name) &&
    name.split('/').every((p) => p !== '' && p !== '.' && p !== '..')
  );
}

const bad = () => new Error('El fichero no es una copia de seguridad válida (ZIP dañado)');

async function pump(stream: ReadableStream<Uint8Array>, limit: number): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      await reader.cancel();
      throw bad();
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let p = 0;
  for (const c of chunks) { out.set(c, p); p += c.length; }
  return out;
}

const through = (data: Uint8Array, t: CompressionStream | DecompressionStream, limit: number): Promise<Uint8Array> => {
  const w = t.writable.getWriter();
  const done = w.write(data as BufferSource).then(() => w.close());
  const out = pump(t.readable as ReadableStream<Uint8Array>, limit);
  return Promise.all([done, out]).then(([, o]) => o);
};

export const canDeflate = (): boolean => typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';

function dosDateTime(d = new Date()): { time: number; date: number } {
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    date: ((Math.max(d.getFullYear(), 1980) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

/** Escribe un ZIP en memoria. */
export async function writeZip(entries: ZipInput[]): Promise<Uint8Array> {
  if (entries.length > MAX_ENTRIES) throw new Error('Demasiados ficheros para la copia');
  const { time, date } = dosDateTime();
  const parts: Uint8Array[] = [];
  const central: { name: Uint8Array; method: number; crc: number; csize: number; usize: number; offset: number }[] = [];
  let offset = 0;
  const push = (b: Uint8Array) => { parts.push(b); offset += b.length; };
  const deflate = canDeflate();
  for (const e of entries) {
    if (!safeEntryName(e.name)) throw new Error('Nombre de fichero no válido en la copia: ' + e.name);
    const raw = e.data;
    const useDeflate = !!e.deflate && deflate && raw.length > 0;
    const packed = useDeflate ? await through(raw, new CompressionStream('deflate-raw'), raw.length + 1024 * 1024) : raw;
    if (raw.length >= 0xffffffff || offset >= 0xffffffff) throw new Error('La copia supera los 4 GB');
    const name = new TextEncoder().encode(e.name);
    const local = new Uint8Array(30);
    const v = new DataView(local.buffer);
    const crc = crc32(raw);
    v.setUint32(0, SIG_LOCAL, true);
    v.setUint16(4, 20, true);
    v.setUint16(6, 0x0800, true); // nombres en UTF-8
    v.setUint16(8, useDeflate ? 8 : 0, true);
    v.setUint16(10, time, true);
    v.setUint16(12, date, true);
    v.setUint32(14, crc, true);
    v.setUint32(18, packed.length, true);
    v.setUint32(22, raw.length, true);
    v.setUint16(26, name.length, true);
    central.push({ name, method: useDeflate ? 8 : 0, crc, csize: packed.length, usize: raw.length, offset });
    push(local); push(name); push(packed);
  }
  const cdStart = offset;
  for (const c of central) {
    const h = new Uint8Array(46);
    const v = new DataView(h.buffer);
    v.setUint32(0, SIG_CENTRAL, true);
    v.setUint16(4, 20, true);
    v.setUint16(6, 20, true);
    v.setUint16(8, 0x0800, true);
    v.setUint16(10, c.method, true);
    v.setUint16(12, time, true);
    v.setUint16(14, date, true);
    v.setUint32(16, c.crc, true);
    v.setUint32(20, c.csize, true);
    v.setUint32(24, c.usize, true);
    v.setUint16(28, c.name.length, true);
    v.setUint32(42, c.offset, true);
    push(h); push(c.name);
  }
  const eocd = new Uint8Array(22);
  const v = new DataView(eocd.buffer);
  v.setUint32(0, SIG_EOCD, true);
  v.setUint16(8, central.length, true);
  v.setUint16(10, central.length, true);
  v.setUint32(12, offset - cdStart, true);
  v.setUint32(16, cdStart, true);
  push(eocd);
  const out = new Uint8Array(offset);
  let p = 0;
  for (const b of parts) { out.set(b, p); p += b.length; }
  return out;
}

/** Lee y valida el directorio central. */
export function listZip(zip: Uint8Array): ZipEntry[] {
  const size = zip.length;
  if (size < 22 || size > MAX_ZIP_BYTES) throw bad();
  const dv = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let p = size - 22;
  const min = Math.max(0, size - 22 - 0xffff);
  while (p >= min && dv.getUint32(p, true) !== SIG_EOCD) p--;
  if (p < min) throw bad();
  const total = dv.getUint16(p + 10, true);
  const cdSize = dv.getUint32(p + 12, true);
  const cdOffset = dv.getUint32(p + 16, true);
  if (dv.getUint16(p + 4, true) !== 0 || dv.getUint16(p + 6, true) !== 0 || dv.getUint16(p + 8, true) !== total) throw bad();
  if (total === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) throw new Error('ZIP64 no soportado');
  if (total > MAX_ENTRIES || cdOffset + cdSize > size) throw bad();
  const entries: ZipEntry[] = [];
  const seen = new Set<string>();
  let q = cdOffset;
  const end = cdOffset + cdSize;
  for (let i = 0; i < total; i++) {
    if (q + 46 > end || dv.getUint32(q, true) !== SIG_CENTRAL) throw bad();
    const flags = dv.getUint16(q + 8, true);
    const method = dv.getUint16(q + 10, true);
    const crc = dv.getUint32(q + 16, true);
    const csize = dv.getUint32(q + 20, true);
    const usize = dv.getUint32(q + 24, true);
    const nameLen = dv.getUint16(q + 28, true);
    const extraLen = dv.getUint16(q + 30, true);
    const commentLen = dv.getUint16(q + 32, true);
    const offset = dv.getUint32(q + 42, true);
    if (q + 46 + nameLen > end) throw bad();
    const name = new TextDecoder('utf-8').decode(zip.subarray(q + 46, q + 46 + nameLen));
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
}

/** Contenido de una entrada comprobando tamaño y CRC (protege contra «zip bombs» y corrupción). */
export async function readEntry(zip: Uint8Array, entry: ZipEntry): Promise<Uint8Array> {
  const dv = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  if (entry.offset + 30 > zip.length || dv.getUint32(entry.offset, true) !== SIG_LOCAL) throw bad();
  const start = entry.offset + 30 + dv.getUint16(entry.offset + 26, true) + dv.getUint16(entry.offset + 28, true);
  if (start + entry.csize > zip.length) throw bad();
  const packed = zip.subarray(start, start + entry.csize);
  let raw: Uint8Array;
  if (entry.method === 8) {
    if (!canDeflate()) throw new Error('Este navegador no puede descomprimir la copia');
    try {
      raw = await through(packed, new DecompressionStream('deflate-raw'), Math.max(entry.usize, 1));
    } catch {
      throw bad();
    }
  } else raw = packed;
  if (raw.length !== entry.usize || crc32(raw) !== entry.crc) throw new Error('La copia está dañada (suma de comprobación incorrecta)');
  return raw;
}
