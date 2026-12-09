import 'fake-indexeddb/auto';
import { DataService } from './data-service';
import { DOC_VERSION, TABLES, newDoc } from './doc';
import { DOC_V1_FIXTURE } from './fixtures';
import { MIGRATIONS, Migration, migrateDoc } from './migrations';
import { MemoryStorage } from './storage';

describe('migraciones', () => {
  it('el fixture v1 se migra a la versión actual conservando sus datos', () => {
    const { doc, from, migrated } = migrateDoc(DOC_V1_FIXTURE);
    expect([from, migrated, doc.version]).toEqual([1, true, DOC_VERSION]);
    expect(doc.tables.garment[0]['notes']).toBe('del fixture');
    expect(doc.meta['theme']).toBe('dark');
    expect(doc.meta['createdAt']).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    for (const t of TABLES) expect(Array.isArray(doc.tables[t])).toBe(true);
    expect(DOC_V1_FIXTURE.version).toBe(1); // no modifica la entrada
  });

  it('un documento actual no se toca', () => {
    const r = migrateDoc(newDoc());
    expect([r.from, r.migrated]).toEqual([DOC_VERSION, false]);
  });

  it('las migraciones están numeradas sin huecos y terminan en la versión actual', () => {
    expect(MIGRATIONS.map((m) => m.to)).toEqual(Array.from({ length: DOC_VERSION - 1 }, (_, i) => i + 2));
  });

  it('aplica en orden solo las que faltan', () => {
    const calls: number[] = [];
    const ms: Migration[] = [3, 2, 4].map((to) => ({ to, name: 'm' + to, up: () => void calls.push(to) }));
    const r = migrateDoc({ version: 2, tables: {}, meta: {} }, ms, 4);
    expect(calls).toEqual([3, 4]);
    expect(r.doc.version).toBe(4);
  });

  it('rechaza versiones más recientes y formas no válidas', () => {
    expect(() => migrateDoc({ ...newDoc(), version: DOC_VERSION + 1 })).toThrow('versión más reciente');
    for (const bad of [null, 5, {}, { version: 0, tables: {} }, { version: 1.5, tables: {} }, { version: 1 }, { version: 1, tables: [] },
      { version: 1, tables: { garment: 3 } }, { version: 1, tables: {}, meta: [] }]) {
      expect(() => migrateDoc(bad)).toThrow('formato reconocido');
    }
  });

  it('un documento sin meta recibe uno vacío', () => {
    const r = migrateDoc({ version: 2, tables: {} });
    expect(r.doc.meta).toEqual({});
  });
});

describe('DataService con un documento antiguo', () => {
  it('migra al abrir, guarda y deja una copia automática del original', async () => {
    const storage = new MemoryStorage();
    storage.saved = structuredClone(DOC_V1_FIXTURE);
    const s = new DataService();
    s.useStorage(storage);
    expect((await s.listGarments())[0].notes).toBe('del fixture');
    expect(storage.saved!.version).toBe(DOC_VERSION);
    const names = await storage.backupNames();
    expect(names).toHaveLength(1);
    expect(names[0]).toMatch(/^\d{14}-antes-de-migrar-v1$/);
    expect((await storage.getBackup(names[0]))!.version).toBe(1);
  });

  it('un documento de una versión más reciente no se abre ni se toca', async () => {
    const storage = new MemoryStorage();
    storage.saved = { ...newDoc(), version: DOC_VERSION + 1 };
    const s = new DataService();
    s.useStorage(storage);
    await expect(s.listCatalog('types')).rejects.toThrow('versión más reciente');
    expect(storage.saves).toBe(0);
  });

  it('copias automáticas: conserva solo las 7 últimas', async () => {
    const storage = new MemoryStorage();
    const s = new DataService();
    s.useStorage(storage);
    for (let i = 0; i < 9; i++) {
      await s.autoBackup('prueba' + i);
      await new Promise((r) => setTimeout(r, 1100 / 9)); // nombres distintos aunque vayan seguidas
    }
    const names = await storage.backupNames();
    expect(names).toHaveLength(7);
    expect(names.some((n) => n.endsWith('prueba0'))).toBe(false);
    expect(names.some((n) => n.endsWith('prueba8'))).toBe(true);
  });
});

describe('estado del almacenamiento', () => {
  const nav = (storage: unknown) => vi.stubGlobal('navigator', { storage });
  afterEach(() => vi.unstubAllGlobals());
  const svc = () => new DataService();

  it('pide persist una vez si no está concedido y calcula el uso', async () => {
    const persist = vi.fn(async () => true);
    nav({ persisted: async () => false, persist, estimate: async () => ({ usage: 50, quota: 1000 }) });
    expect(await svc().storageStatus(true)).toEqual({ persisted: true, usage: 50, quota: 1000, nearLimit: false });
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('sin petición solo consulta; ya concedido no vuelve a pedir', async () => {
    const persist = vi.fn(async () => true);
    nav({ persisted: async () => false, persist, estimate: async () => ({ usage: 0, quota: 10 }) });
    expect((await svc().storageStatus()).persisted).toBe(false);
    expect(persist).not.toHaveBeenCalled();
    nav({ persisted: async () => true, persist, estimate: async () => ({ usage: 0, quota: 10 }) });
    expect((await svc().storageStatus(true)).persisted).toBe(true);
    expect(persist).not.toHaveBeenCalled();
  });

  it('avisa cerca del límite (≥ 80 %)', async () => {
    nav({ persisted: async () => true, estimate: async () => ({ usage: 80, quota: 100 }) });
    expect((await svc().storageStatus()).nearLimit).toBe(true);
    nav({ persisted: async () => true, estimate: async () => ({ usage: 79, quota: 100 }) });
    expect((await svc().storageStatus()).nearLimit).toBe(false);
  });

  it('sin API o con errores devuelve datos desconocidos sin romper', async () => {
    nav(undefined);
    expect(await svc().storageStatus(true)).toEqual({ persisted: null, usage: null, quota: null, nearLimit: false });
    nav({ persisted: async () => { throw new Error('x'); }, estimate: async () => { throw new Error('y'); } });
    expect(await svc().storageStatus(true)).toEqual({ persisted: null, usage: null, quota: null, nearLimit: false });
    nav({ persisted: async () => false, estimate: async () => ({}) });
    expect((await svc().storageStatus()).nearLimit).toBe(false);
  });
});
