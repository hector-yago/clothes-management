import 'fake-indexeddb/auto';
import { DataService } from './data-service';
import { DOC_VERSION } from './doc';
import { DB_NAME, IdbStorage, MemoryStorage } from './storage';

function service(storage = new MemoryStorage()) {
  const s = new DataService();
  s.useStorage(storage);
  return { s, storage };
}

describe('DataService', () => {
  it('la primera vez crea el documento con la semilla y lo guarda', async () => {
    const { s, storage } = service();
    expect((await s.listCatalog('types')).length).toBeGreaterThan(5);
    expect(storage.saved?.version).toBe(DOC_VERSION);
    expect(storage.saves).toBe(1);
  });

  it('about y ajustes: versión, tema por defecto y validación', async () => {
    const { s } = service();
    const about = await s.about();
    expect(about.appVersion).toMatch(/^\d+\.\d+\.\d+$/);
    expect(about.lastBackupAt).toBeNull();
    expect(await s.getSettings()).toEqual({ theme: 'system' });
    expect(await s.setSettings({ theme: 'dark' })).toEqual({ theme: 'dark' });
    expect(await s.setSettings({})).toEqual({ theme: 'dark' });
    await expect(s.setSettings({ theme: 'rosa' as never })).rejects.toThrow('Tema no válido');
    expect((await s.getSettings()).theme).toBe('dark');
  });

  it('los cambios persisten y otro servicio los lee del mismo almacén', async () => {
    const { s, storage } = service();
    const id = await s.saveCatalogItem('seasons', { name: 'Monzón' });
    const other = service(storage).s;
    expect((await other.listCatalog('seasons')).some((r) => r.id === id)).toBe(true);
    await s.removeCatalogItem('seasons', id);
    expect((await s.listCatalog('seasons')).some((r) => r.id === id)).toBe(false);
  });

  it('una operación que falla no deja cambios ni guarda', async () => {
    const { s, storage } = service();
    await s.listCatalog('types');
    const saves = storage.saves;
    await expect(s.saveCatalogItem('seasons', { name: 'Verano' })).rejects.toThrow('Ya existe');
    expect(storage.saves).toBe(saves);
    expect((await s.listCatalog('seasons')).filter((r) => r['name'] === 'Verano')).toHaveLength(1);
  });

  it('las escrituras seguidas se serializan y siguen funcionando tras un fallo', async () => {
    const { s } = service();
    const results = await Promise.allSettled([
      s.saveCatalogItem('seasons', { name: 'A' }),
      s.saveCatalogItem('seasons', { name: 'A' }),
      s.saveCatalogItem('seasons', { name: 'B' }),
    ]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected', 'fulfilled']);
    const seasons = (await s.listCatalog('seasons')).map((r) => r['name']);
    expect(seasons).toEqual(expect.arrayContaining(['A', 'B']));
  });

  it('lo que aún no está portado avisa con un error claro', () => {
    const { s } = service();
    expect(() => s.createBackup()).toThrow('Todavía no disponible');
  });
});

describe('IdbStorage', () => {
  beforeEach(async () => {
    await new Promise((r) => {
      const q = indexedDB.deleteDatabase(DB_NAME);
      q.onsuccess = q.onerror = () => r(null);
    });
  });

  it('guarda y recupera el documento; vacío devuelve null', async () => {
    const st = new IdbStorage();
    expect(await st.load()).toBeNull();
    const { s } = service(st as never);
    await s.saveCatalogItem('seasons', { name: 'Otra' });
    const again = new IdbStorage();
    const doc = await again.load();
    expect(doc?.tables.season.some((r) => r['name'] === 'Otra')).toBe(true);
    await st.close();
    await again.close();
  });

  it('actualiza una base de la versión 1 sin perder el documento y guarda copias', async () => {
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('doc');
        req.result.createObjectStore('photos');
      };
      req.onsuccess = () => {
        const tx = req.result.transaction('doc', 'readwrite');
        tx.objectStore('doc').put({ version: 1, tables: {}, meta: { theme: 'dark' } }, 'main');
        tx.oncomplete = () => { req.result.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
    });
    const st = new IdbStorage();
    expect((await st.load())?.meta['theme']).toBe('dark');
    await st.putBackup('20261209000000-prueba', { version: 2, tables: {} as never, meta: {} });
    await st.putBackup('20261209000001-otra', { version: 2, tables: {} as never, meta: {} });
    expect(await st.backupNames()).toEqual(['20261209000000-prueba', '20261209000001-otra']);
    expect((await st.getBackup('20261209000000-prueba'))?.version).toBe(2);
    await st.deleteBackup('20261209000000-prueba');
    expect(await st.getBackup('20261209000000-prueba')).toBeNull();
    await st.close();
  });

  it('crea los almacenes de documento, fotos y copias', async () => {
    const st = new IdbStorage();
    const db = await st.db();
    expect([...db.objectStoreNames].sort()).toEqual(['backups', 'doc', 'photos']);
    await st.close();
  });
});

describe('DataService: fotos', () => {
  const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
  const decoder = (w = 3000, h = 2000) => async () => ({
    width: w, height: h, close: () => undefined,
    draw: async (dw: number, dh: number) => new Blob([`${dw}x${dh}`], { type: 'image/jpeg' }),
  });

  async function setup() {
    const { s, storage } = service();
    const base = {
      id: null, typeId: 1, subtypeId: null, primaryColorId: 7, secondaryColorId: null, sizeId: 3, conditionId: 2,
      formalityId: null, acquiredOn: null, notes: null, seasonIds: [],
    };
    const gid = await s.saveGarment(base);
    let next: Blob | null = new Blob([JPG], { type: 'image/jpeg' });
    s.useBrowser({ pick: async () => next, decode: decoder() });
    return { s, storage, gid, setNext: (b: Blob | null) => (next = b) };
  }
  const urls = () => {
    let n = 0;
    const created: string[] = [], revoked: string[] = [];
    vi.stubGlobal('URL', Object.assign(URL, {
      createObjectURL: () => { const u = 'blob:test/' + n++; created.push(u); return u; },
      revokeObjectURL: (u: string) => revoked.push(u),
    }));
    return { created, revoked };
  };
  afterEach(() => vi.unstubAllGlobals());

  it('elegir, previsualizar y guardar: foto reducida y miniatura en el almacén', async () => {
    const { s, storage, gid } = await setup();
    const token = await s.pickPhoto();
    expect(token).toBeTruthy();
    expect(await s.previewPhoto(token!)).toMatch(/^data:/);
    const name = await s.setPhoto(gid, token!);
    expect(name).toMatch(/^[0-9a-f-]{36}\.jpg$/);
    expect((await s.getGarment(gid)).photoPath).toBe(name);
    const stored = await storage.getPhoto(name);
    expect(await stored!.full.text()).toBe('1600x1067');
    expect(await stored!.thumb.text()).toBe('320x213');
    await expect(s.setPhoto(gid, token!)).rejects.toThrow('ya no está disponible'); // el token se consume
  });

  it('cancelar el selector no hace nada; una foto no válida avisa', async () => {
    const { s, setNext } = await setup();
    setNext(null);
    expect(await s.pickPhoto()).toBeNull();
    setNext(new Blob([new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])]));
    await expect(s.pickPhoto()).rejects.toThrow('JPG o PNG');
    await expect(s.previewPhoto('nada')).rejects.toThrow('ya no está disponible');
  });

  it('getPhoto devuelve una URL blob reutilizada y rechaza nombres raros o inexistentes', async () => {
    const { created } = urls();
    const { s, gid } = await setup();
    const name = await s.setPhoto(gid, (await s.pickPhoto())!);
    const a = await s.getPhoto(name, true);
    expect(await s.getPhoto(name, true)).toBe(a);
    expect(await s.getPhoto(name, false)).not.toBe(a);
    expect(created).toHaveLength(2);
    await expect(s.getPhoto('../x.jpg', true)).rejects.toThrow('no válido');
    await expect(s.getPhoto('11111111-1111-1111-1111-111111111111.jpg', true)).rejects.toThrow('No se encuentra');
  });

  it('cambiar la foto borra la anterior y revoca sus URL; quitar la foto también', async () => {
    const { revoked } = urls();
    const { s, storage, gid } = await setup();
    const first = await s.setPhoto(gid, (await s.pickPhoto())!);
    await s.getPhoto(first, true);
    await s.getPhoto(first, false);
    const second = await s.setPhoto(gid, (await s.pickPhoto())!);
    expect(await storage.photoNames()).toEqual([second]);
    expect(revoked).toHaveLength(2);
    await s.getPhoto(second, true);
    await s.removePhoto(gid);
    expect(await storage.photoNames()).toEqual([]);
    expect(revoked).toHaveLength(3);
    expect((await s.getGarment(gid)).photoPath).toBeNull();
    await s.removePhoto(gid); // sin foto: no hace nada
  });

  it('si la prenda no existe no queda la foto huérfana', async () => {
    const { s, storage } = await setup();
    await expect(s.setPhoto(9999, (await s.pickPhoto())!)).rejects.toThrow('ya no existe');
    expect(await storage.photoNames()).toEqual([]);
  });

  it('solo se recuerdan las últimas fotos elegidas sin usar', async () => {
    const { s } = await setup();
    const tokens: string[] = [];
    for (let i = 0; i < 5; i++) tokens.push((await s.pickPhoto())!);
    await expect(s.previewPhoto(tokens[0])).rejects.toThrow('ya no está disponible');
    expect(await s.previewPhoto(tokens[4])).toMatch(/^data:/);
  });

  // fake-indexeddb clona el Blob de jsdom como objeto plano: aquí solo se comprueba el ciclo de claves;
  // el Blob real en IndexedDB se verifica en la prueba manual en iPhone (T13).
  it('IdbStorage guarda las fotos por nombre, las lista y las borra', async () => {
    const st = new IdbStorage();
    await st.putPhoto('a.jpg', { full: new Blob(['grande'], { type: 'image/jpeg' }), thumb: new Blob(['peque']) });
    const got = await st.getPhoto('a.jpg');
    expect(got).not.toBeNull();
    expect(Object.keys(got!).sort()).toEqual(['full', 'thumb']);
    expect(await st.photoNames()).toEqual(['a.jpg']);
    await st.deletePhoto('a.jpg');
    expect(await st.getPhoto('a.jpg')).toBeNull();
    await st.close();
  });
});
