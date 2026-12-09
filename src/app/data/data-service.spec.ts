import 'fake-indexeddb/auto';
import { DataService } from './data-service';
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
    expect(storage.saved?.version).toBe(1);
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
    expect(() => s.pickPhoto()).toThrow('Todavía no disponible');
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

  it('crea el almacén de fotos para las tareas siguientes', async () => {
    const st = new IdbStorage();
    const db = await st.db();
    expect([...db.objectStoreNames].sort()).toEqual(['doc', 'photos']);
    await st.close();
  });
});
