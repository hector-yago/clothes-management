import { Decoded } from './photos';
import { DataService } from './data-service';
import { backupDue, buildBackup, parseBackup } from './backup';
import { newDoc } from './doc';
import { deliverFile } from './files';
import { MemoryStorage } from './storage';
import { base, id } from './test-helpers';
import { writeZip } from './zip';

const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 9]);
const jpgBlob = () => new Blob([JPG], { type: 'image/jpeg' });
const decoder = async (): Promise<Decoded> => ({ width: 800, height: 600, draw: async () => jpgBlob(), close: () => undefined });
const UUID = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;

function make(storage = new MemoryStorage()) {
  const s = new DataService();
  const delivered: File[] = [];
  let next: File | null = null;
  s.useStorage(storage);
  s.useBrowser({
    decode: decoder,
    pick: async () => new Blob([JPG], { type: 'image/jpeg' }),
    pickFile: async () => next,
    deliver: async (f) => { delivered.push(f); return 'downloaded'; },
  });
  return { s, storage, delivered, choose: (f: File | null) => (next = f) };
}

async function withGarment(s: DataService) {
  const d = newDoc();
  const gid = await s.saveGarment(base(d));
  await s.setPhoto(gid, (await s.pickPhoto())!);
  return gid;
}

/** ZIP con el formato de la versión de escritorio (sin `source`), como lo genera electron/export.js. */
async function desktopZip(over: { tables?: object; extra?: string; photo?: string | null } = {}) {
  const d = newDoc();
  const tables: Record<string, object[]> = JSON.parse(JSON.stringify(d.tables));
  const photo = over.photo === undefined ? UUID(1) + '.png' : over.photo;
  tables['garment'] = [{
    id: 1, type_id: id(d, 'garment_type', 'Camiseta'), subtype_id: null, primary_color_id: id(d, 'color', 'Azul'), secondary_color_id: null,
    size_id: null, condition_id: id(d, 'condition', 'Bueno'), formality_id: null, acquired_on: '2026-01-15', notes: null, photo_path: photo, status: 'ACTIVE', discarded_on: null,
    disposal_reason_id: null, created_at: '2026-01-15 10:00:00',
  }];
  const json = { format: 'clothes-management-export', formatVersion: 1, app: 'clothes-management', appVersion: '0.1.1', schemaVersion: 1, exportedAt: '2026-11-01T10:00:00.000Z', photos: photo ? [photo] : [], tables: { ...tables, ...(over.tables ?? {}) } };
  const entries = [{ name: 'export.json', data: new TextEncoder().encode(JSON.stringify(json)) }];
  if (photo && /^[0-9a-f-]{36}\./.test(photo)) entries.push({ name: 'photos/' + photo, data: PNG });
  if (over.extra) entries.push({ name: over.extra.replace('../', 'aa/'), data: new Uint8Array([1]) });
  const zip = await writeZip(entries);
  return over.extra ? forge(zip, over.extra) : zip;
}

/** El escritor se niega a crear nombres hostiles, así que se parchea un nombre de igual longitud. */
function forge(zip: Uint8Array, hostile: string): Uint8Array {
  const safe = hostile.replace(/\.\.|\//g, (m) => (m === '..' ? 'aa' : '/'));
  const out = zip.slice();
  const a = new TextEncoder().encode(safe), b = new TextEncoder().encode(hostile);
  for (let i = 0; i + a.length <= out.length; i++) if (a.every((c, k) => out[i + k] === c)) out.set(b, i);
  return out;
}
const asFile = (b: Uint8Array, name = 'x.zip') => new File([b as BlobPart], name);

describe('copia de seguridad', () => {
  it('ida y vuelta: prendas y fotos (original y miniatura) sobreviven a exportar e importar', async () => {
    const a = make();
    const gid = await withGarment(a.s);
    const result = await a.s.createBackup();
    expect(result).toMatchObject({ photos: 1, delivery: 'downloaded' });
    expect(a.delivered[0].name).toMatch(/^armario-\d{4}-\d{2}-\d{2}\.zip$/);
    expect((await a.s.about()).lastBackupAt).toBe(result!.createdAt);

    const b = make();
    b.choose(a.delivered[0]);
    expect(await b.s.chooseBackup()).toMatchObject({ source: 'pwa', garments: 1, photos: 1 });
    const r = await b.s.restoreBackup();
    expect(r).toMatchObject({ photos: 1, skippedPhotos: 0 });
    const g = await b.s.getGarment(gid);
    expect(g.photoPath).toMatch(/\.jpg$/);
    const stored = await b.storage.getPhoto(g.photoPath!);
    expect(stored?.full.size).toBe(JPG.length);
    expect(stored?.thumb.size).toBe(JPG.length);
  });

  it('cancelar la entrega no marca la copia como hecha', async () => {
    const a = make();
    a.s.useBrowser({ deliver: async () => null });
    expect(await a.s.createBackup()).toBeNull();
    expect((await a.s.about()).lastBackupAt).toBeNull();
  });

  it('importa el formato del PC: reduce la foto, la renombra a .jpg y guarda copia previa', async () => {
    const b = make();
    await b.s.listCatalog('types');
    b.choose(asFile(await desktopZip()));
    expect(await b.s.chooseBackup()).toMatchObject({ source: 'desktop', garments: 1, photos: 1 });
    const r = await b.s.restoreBackup();
    expect(r.safetyCopy).toMatch(/antes-de-restaurar$/);
    expect(await b.storage.photoNames()).toEqual([UUID(1) + '.jpg']);
    expect((await b.s.getGarment(1)).photoPath).toBe(UUID(1) + '.jpg');
    expect(b.storage.backups.size).toBe(1);
  });

  it('una foto ausente o ilegible no impide importar: se cuenta como omitida', async () => {
    const b = make();
    b.choose(asFile(await desktopZip({ photo: null })));
    await b.s.chooseBackup();
    expect((await b.s.restoreBackup()).skippedPhotos).toBe(0);

    b.s.useBrowser({ decode: async () => { throw new Error('no se puede decodificar'); } });
    b.choose(asFile(await desktopZip()));
    await b.s.chooseBackup();
    expect((await b.s.restoreBackup()).skippedPhotos).toBe(1);
    expect((await b.s.getGarment(1)).photoPath).toBeNull();
  });

  it('si falla al guardar, vuelve atrás: datos y fotos como estaban', async () => {
    const a = make();
    const gid = await withGarment(a.s);
    const before = await a.storage.photoNames();
    a.choose(asFile(await desktopZip()));
    await a.s.chooseBackup();
    const original = a.storage.save.bind(a.storage);
    let calls = 0;
    a.storage.save = async (d) => {
      if (calls++ === 0) throw new Error('disco lleno');
      return original(d);
    };
    await expect(a.s.restoreBackup()).rejects.toThrow('disco lleno');
    expect(await a.storage.photoNames()).toEqual(before);
    expect((await a.s.getGarment(gid)).photoPath).toBe(before[0]);
    expect((await a.s.listGarments()).length).toBe(1);
  });

  it('restaurar sin haber elegido nada, o tras cancelar, falla sin tocar los datos', async () => {
    const a = make();
    await expect(a.s.restoreBackup()).rejects.toThrow('Elige primero');
    a.choose(asFile(await desktopZip()));
    await a.s.chooseBackup();
    a.s.cancelBackup();
    await expect(a.s.restoreBackup()).rejects.toThrow('Elige primero');
    a.choose(null);
    expect(await a.s.chooseBackup()).toBeNull();
  });

  describe('rechaza ficheros no fiables', () => {
    const bad = (bytes: Uint8Array) => parseBackup(bytes);
    it('lo que no es un ZIP o no es una copia', async () => {
      await expect(bad(new TextEncoder().encode('hola'))).rejects.toThrow();
      await expect(bad(await writeZip([{ name: 'otro.txt', data: new Uint8Array([1]) }]))).rejects.toThrow('no es una copia');
      await expect(bad(await writeZip([{ name: 'export.json', data: new TextEncoder().encode('{no json') }]))).rejects.toThrow('no es una copia');
      await expect(bad(await writeZip([{ name: 'export.json', data: new TextEncoder().encode('{"format":"otra"}') }]))).rejects.toThrow('no es una copia');
    });
    it('ficheros ajenos, rutas con ../ y nombres de foto raros', async () => {
      await expect(bad(await desktopZip({ extra: 'script.js' }))).rejects.toThrow();
      await expect(bad(await desktopZip({ extra: 'photos/../x.jpg' }))).rejects.toThrow();
      await expect(bad(await desktopZip({ extra: 'photos/no-uuid.jpg' }))).rejects.toThrow('no reconocidos');
    });
    it('tablas incompletas, referencias rotas y datos fuera de rango', async () => {
      const d = newDoc();
      await expect(bad(await desktopZip({ tables: { color: 'x' } }))).rejects.toThrow('Falta la tabla color');
      await expect(bad(await desktopZip({ tables: { target: [{ id: 1, type_id: 99999, subtype_id: null, desired_qty: 1 }] } }))).rejects.toThrow();
      await expect(bad(await desktopZip({ tables: { target: [{ id: 1, type_id: d.tables.garment_type[0]['id'], subtype_id: null, desired_qty: 100000 }] } }))).rejects.toThrow();
      await expect(bad(await desktopZip({ photo: '../../etc/passwd.png' }))).rejects.toThrow();
    });
    it('una foto listada que no está en el ZIP', async () => {
      const zip = await desktopZip();
      const d = await parseBackup(zip);
      expect(d.photos.size).toBe(1);
      const entries = [{ name: 'export.json', data: new TextEncoder().encode(JSON.stringify({ format: 'clothes-management-export', formatVersion: 1, app: 'clothes-management', photos: [UUID(2) + '.png'], tables: d.doc.tables })) }];
      await expect(parseBackup(await writeZip(entries))).rejects.toThrow('Falta la foto');
    });
    it('una copia de una versión futura del documento', async () => {
      const doc = newDoc();
      const json = { format: 'clothes-management-export', formatVersion: 1, app: 'clothes-management', source: 'pwa', docVersion: 99, tables: doc.tables };
      await expect(parseBackup(await writeZip([{ name: 'export.json', data: new TextEncoder().encode(JSON.stringify(json)) }]))).rejects.toThrow('más reciente');
    });
  });

  it('buildBackup deja las fotos sin comprimir y export.json comprimido', async () => {
    const { bytes, info } = await buildBackup(newDoc(), [{ name: UUID(3) + '.jpg', full: jpgBlob(), thumb: jpgBlob() }], '1.0.0', new Date('2026-12-09T10:00:00Z'));
    expect(info).toMatchObject({ photos: 1, garments: 0, exportedAt: '2026-12-09T10:00:00.000Z' });
    const back = await parseBackup(bytes);
    expect(back.photos.get(UUID(3))?.thumb).toBeDefined();
  });
});

describe('CSV y entrega', () => {
  it('las celdas con fórmula se neutralizan y el CSV lleva BOM y «;»', async () => {
    const a = make();
    const r = await a.s.saveCsv('../mi tabla.csv', ['Tipo', 'Nota'], [['=HYPERLINK("x")', '@cmd'], ['+1', 'normal']]);
    expect(r).toEqual({ path: 'mi tabla.csv', count: 2 });
    const raw = new Uint8Array(await a.delivered[0].arrayBuffer());
    expect([...raw.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const text = new TextDecoder().decode(raw);
    expect(text).toContain(`"'=HYPERLINK(""x"")";"'@cmd"`);
    expect(text).toContain(`"'+1";"normal"`);
  });
  it('rechaza tablas mal formadas y nombres que no son CSV usan el de por defecto', async () => {
    const a = make();
    await expect(a.s.saveCsv('x.csv', ['A'], [['1', '2']])).rejects.toThrow('Tabla no válida');
    await a.s.saveCsv('raro.exe', ['A'], [['1']]);
    expect(a.delivered[0].name).toBe('exportacion.csv');
  });
  it('lista de compra: solo lo que falta', async () => {
    const a = make();
    const d = newDoc();
    const typeId = id(d, 'garment_type', 'Camiseta');
    await a.s.addTarget({ typeId, subtypeId: null, desiredQty: 3 });
    const r = await a.s.exportShoppingCsv();
    expect(r).toEqual({ path: 'lista-de-compra.csv', count: 1 });
    expect(await a.delivered[0].text()).toContain('"Camiseta";"";"3";"0";"3"');
  });
});

describe('entrega de ficheros', () => {
  const file = new File(['x'], 'a.zip');
  afterEach(() => vi.unstubAllGlobals());
  it('usa la hoja de compartir si admite archivos', async () => {
    const share = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { canShare: () => true, share });
    expect(await deliverFile(file, 'T')).toBe('shared');
    expect(share).toHaveBeenCalled();
  });
  it('cancelar al compartir devuelve null; otro error cae a la descarga', async () => {
    vi.stubGlobal('navigator', { canShare: () => true, share: async () => { throw new DOMException('x', 'AbortError'); } });
    expect(await deliverFile(file, 'T')).toBeNull();
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    vi.stubGlobal('navigator', { canShare: () => true, share: async () => { throw new Error('fallo'); } });
    expect(await deliverFile(file, 'T')).toBe('downloaded');
    expect(click).toHaveBeenCalled();
  });
  it('sin Web Share, descarga', async () => {
    vi.stubGlobal('navigator', {});
    URL.createObjectURL = vi.fn(() => 'blob:y');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    expect(await deliverFile(file, 'T')).toBe('downloaded');
  });
});

describe('aviso de copia', () => {
  const now = new Date('2026-12-09T12:00:00Z');
  it('avisa a los 14 días, no antes, y nunca sin datos', () => {
    expect(backupDue('2026-11-20T12:00:00Z', true, null, now)).toBe(true);
    expect(backupDue('2026-11-30T12:00:00Z', true, null, now)).toBe(false);
    expect(backupDue(null, true, null, now)).toBe(true);
    expect(backupDue(null, false, null, now)).toBe(false);
    expect(backupDue(null, true, '2026-12-05 10:00:00', now)).toBe(false);
  });
});
