import { crc32, listZip, MAX_ENTRY_BYTES, readEntry, safeEntryName, writeZip } from './zip';

const enc = (s: string) => new TextEncoder().encode(s);
const text = 'Camiseta azul\n'.repeat(200);
const eocdAt = (b: Uint8Array) => { for (let i = b.length - 22; i >= 0; i--) if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 5 && b[i + 3] === 6) return i; return -1; };
const dv = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const cdOf = (b: Uint8Array) => dv(b).getUint32(eocdAt(b) + 16, true);

async function sample(): Promise<Uint8Array> {
  return writeZip([
    { name: 'export.json', data: enc(text), deflate: true },
    { name: 'photos/x.png', data: new Uint8Array([1, 2, 3, 4, 5]) },
    { name: 'vacío.txt', data: new Uint8Array(0) },
  ]);
}

describe('zip', () => {
  it('CRC-32 conocido', () => {
    expect(crc32(enc('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array(0))).toBe(0);
  });

  it('ida y vuelta: store, deflate y fichero vacío; nombres en UTF-8', async () => {
    const zip = await sample();
    const list = listZip(zip);
    expect(list.map((e) => e.name)).toEqual(['export.json', 'photos/x.png', 'vacío.txt']);
    expect(list[0].method).toBe(8);
    expect(list[0].csize).toBeLessThan(list[0].usize);
    expect(list[1].method).toBe(0);
    expect(new TextDecoder().decode(await readEntry(zip, list[0]))).toBe(text);
    expect([...(await readEntry(zip, list[1]))]).toEqual([1, 2, 3, 4, 5]);
    expect((await readEntry(zip, list[2])).length).toBe(0);
  });

  it('el escritor rechaza nombres peligrosos', async () => {
    for (const name of ['../x', '/abs', 'a\\b', 'C:/x', 'a//b', './a', '', 'a/../b', 'x\u0000y']) {
      await expect(writeZip([{ name, data: enc('x') }])).rejects.toThrow('no válido');
    }
    expect(safeEntryName('photos/a.jpg')).toBe(true);
    expect(safeEntryName(5)).toBe(false);
  });

  it('detecta CRC erróneo por corrupción de datos', async () => {
    const zip = await sample();
    const e = listZip(zip)[1];
    zip[e.offset + 30 + enc('photos/x.png').length] ^= 0xff;
    await expect(readEntry(zip, listZip(zip)[1])).rejects.toThrow('suma de comprobación');
  });

  it('rechaza ficheros que no son ZIP, truncados o vacíos', async () => {
    expect(() => listZip(enc('esto no es un zip, solo texto de relleno largo'))).toThrow('ZIP dañado');
    expect(() => listZip(enc('PK'))).toThrow('ZIP dañado');
    expect(() => listZip(new Uint8Array(0))).toThrow('ZIP dañado');
    const full = await sample();
    expect(() => listZip(full.subarray(0, full.length - 30))).toThrow('ZIP dañado');
  });

  it('rechaza cifrado, métodos raros y ZIP64', async () => {
    const enc1 = await sample();
    const v1 = dv(enc1), cd1 = cdOf(enc1);
    v1.setUint16(cd1 + 8, v1.getUint16(cd1 + 8, true) | 1, true);
    expect(() => listZip(enc1)).toThrow('cifrada');
    const met = await sample();
    dv(met).setUint16(cdOf(met) + 10, 9, true);
    expect(() => listZip(met)).toThrow('Método');
    const z64 = await sample();
    dv(z64).setUint32(eocdAt(z64) + 16, 0xffffffff, true);
    expect(() => listZip(z64)).toThrow('ZIP64');
  });

  it('rechaza nombres con recorrido de ruta escritos a mano en el directorio central', async () => {
    const zip = await writeZip([{ name: 'abc', data: enc('x') }]);
    zip.set(enc('../'), cdOf(zip) + 46);
    expect(() => listZip(zip)).toThrow('no permitido');
  });

  it('rechaza duplicados', async () => {
    const zip = await writeZip([{ name: 'a.txt', data: enc('1') }, { name: 'b.txt', data: enc('2') }]);
    zip.set(enc('a.txt'), cdOf(zip) + 46 + 5 + 46);
    expect(() => listZip(zip)).toThrow('duplicados');
  });

  it('«zip bomb»: el tamaño declarado limita lo que se descomprime', async () => {
    const zip = await writeZip([{ name: 'big.bin', data: new Uint8Array(100000).fill(7), deflate: true }]);
    dv(zip).setUint32(cdOf(zip) + 24, 10, true); // declara 10 bytes
    await expect(readEntry(zip, listZip(zip)[0])).rejects.toThrow('ZIP dañado');
  });

  it('rechaza entradas que declaran más del límite', async () => {
    const zip = await sample();
    dv(zip).setUint32(cdOf(zip) + 24, MAX_ENTRY_BYTES + 1, true);
    expect(() => listZip(zip)).toThrow('ZIP dañado');
  });

  it('las entradas de carpeta se ignoran', async () => {
    const zip = await writeZip([{ name: 'photos_', data: new Uint8Array(0) }, { name: 'a.txt', data: enc('1') }]);
    zip.set(enc('photos/'), cdOf(zip) + 46);
    // «photos_» y «photos/» miden lo mismo: el escritor no admite «/» final, se parchea como haría otro compresor
    expect(listZip(zip).map((e) => e.name)).toEqual(['a.txt']);
  });

  it('un ZIP con una entrada local dañada se rechaza al leer', async () => {
    const zip = await sample();
    const e = listZip(zip)[1];
    zip[e.offset] = 0;
    await expect(readEntry(zip, e)).rejects.toThrow('ZIP dañado');
  });

  it('un ZIP estándar generado con deflate-raw de la plataforma se lee', async () => {
    const raw = enc(text.repeat(5));
    const cs = new CompressionStream('deflate-raw');
    const w = cs.writable.getWriter();
    void w.write(raw).then(() => w.close());
    const packed = new Uint8Array(await new Response(cs.readable).arrayBuffer());
    const name = enc('a.txt');
    const out = new Uint8Array(30 + name.length + packed.length + 46 + name.length + 22);
    const v = new DataView(out.buffer);
    v.setUint32(0, 0x04034b50, true); v.setUint16(8, 8, true); v.setUint32(14, crc32(raw), true);
    v.setUint32(18, packed.length, true); v.setUint32(22, raw.length, true); v.setUint16(26, name.length, true);
    out.set(name, 30); out.set(packed, 30 + name.length);
    const cd = 30 + name.length + packed.length;
    v.setUint32(cd, 0x02014b50, true); v.setUint16(cd + 10, 8, true); v.setUint32(cd + 16, crc32(raw), true);
    v.setUint32(cd + 20, packed.length, true); v.setUint32(cd + 24, raw.length, true); v.setUint16(cd + 28, name.length, true);
    out.set(name, cd + 46);
    const e = cd + 46 + name.length;
    v.setUint32(e, 0x06054b50, true); v.setUint16(e + 8, 1, true); v.setUint16(e + 10, 1, true);
    v.setUint32(e + 12, 46 + name.length, true); v.setUint32(e + 16, cd, true);
    const list = listZip(out);
    expect(new TextDecoder().decode(await readEntry(out, list[0]))).toBe(text.repeat(5));
  });
});
