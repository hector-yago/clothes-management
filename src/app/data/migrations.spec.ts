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

describe('migración 3: catálogo por categorías', () => {
  const v2 = () => {
    const d = newDoc();
    d.version = 2;
    const g = d.tables.garment_type;
    g.find((r) => r['name'] === 'Calcetines')!['id'] = 7;
    d.tables.garment_type = [
      { id: 7, name: 'Calcetines', category: 'UNDERWEAR', size_system: 'SHOE_EU', active: 1, sort: 7 },
      { id: 8, name: 'Ropa interior', category: 'UNDERWEAR', size_system: 'LETTER', active: 1, sort: 8 },
      { id: 20, name: 'Camiseta', category: 'TOP', size_system: 'LETTER', active: 1, sort: 1 },
    ];
    d.tables.garment_subtype = [
      { id: 24, type_id: 7, name: 'Tobilleros', active: 1, sort: 2 },
      { id: 23, type_id: 7, name: 'Cortos', active: 1, sort: 1 },
      { id: 27, type_id: 8, name: 'Calzoncillo', active: 1, sort: 1 },
    ];
    d.tables.garment = [{ id: 1, type_id: 7, subtype_id: 23, status: 'ACTIVE' }];
    d.tables.target = [{ id: 1, type_id: 8, subtype_id: null, desired_qty: 3 }];
    return d;
  };
  const under = (d: ReturnType<typeof newDoc>) => d.tables.garment_type.filter((t) => t['category'] === 'UNDERWEAR');

  it('crea los tipos nuevos, reutiliza los existentes y mantiene lo que está en uso desactivado', () => {
    const { doc } = migrateDoc(v2());
    const names = under(doc).filter((t) => t['active'] === 1).map((t) => t['name']);
    expect(names).toEqual(['Calcetines', 'Calzoncillos']);
    const socks = doc.tables.garment_type.find((t) => t['name'] === 'Calcetines')!;
    expect(socks['id']).toBe(7); // reutilizado: la prenda sigue enlazada
    const subs = (id: unknown) => doc.tables.garment_subtype.filter((s) => s['type_id'] === id && s['active'] === 1).sort((a, b) => Number(a['sort']) - Number(b['sort'])).map((s) => s['name']);
    expect(subs(7)).toEqual(['Invisibles', 'Tobilleros', 'Clásicos', 'Gruesos']);
    expect(doc.tables.garment_subtype.find((s) => s['id'] === 23)!['active']).toBe(0); // «Cortos» en uso: se desactiva
    expect(doc.tables.garment_subtype.find((s) => s['id'] === 24)!['active']).toBe(1);
    const old = doc.tables.garment_type.find((t) => t['id'] === 8)!;
    expect(old['active']).toBe(0); // «Ropa interior» con objetivo: se desactiva, no se borra
  });

  it('lo que nadie usa se borra y repetir la migración no duplica nada', () => {
    const d = v2();
    d.tables.target = [];
    const { doc } = migrateDoc(d);
    expect(doc.tables.garment_type.some((t) => t['id'] === 8)).toBe(false);
    expect(doc.tables.garment_subtype.some((s) => s['id'] === 27)).toBe(false);
    const again = structuredClone(doc);
    again.version = 2;
    const shape = (d: typeof doc) => d.tables.garment_type.map((t) => `${t['category']}/${t['name']}/${t['active']}`).sort();
    expect(shape(migrateDoc(again).doc)).toEqual(shape(doc));
  });

  it('el documento nuevo y el migrado tienen los mismos tipos activos', () => {
    const { doc } = migrateDoc(v2());
    const key = (d: ReturnType<typeof newDoc>) => d.tables.garment_type.filter((t) => t['category'] === 'UNDERWEAR' && t['active'] === 1).map((t) => t['name']).sort();
    expect(key(doc)).toEqual(key(newDoc()));
  });
});

describe('migración 11: colores agrupados', () => {
  it('cuelga marino, vaquero y claro de Azul sin tocar prendas ni ids', () => {
    const d = newDoc();
    d.version = 10;
    for (const c of d.tables.color) delete c['parent_id'];
    const { doc } = migrateDoc(d);
    const azul = doc.tables.color.find((c) => c['name'] === 'Azul')!;
    const kids = doc.tables.color.filter((c) => c['parent_id'] === azul['id']).map((c) => c['name']);
    expect(kids).toEqual(['Azul marino', 'Azul vaquero', 'Azul claro']);
    expect(doc.tables.color.filter((c) => c['parent_id'] === null).length).toBe(doc.tables.color.length - 7); // + los 4 de Verde (migraciones 12 a 14)
  });
});

describe('migraciones 12 y 13: subcolores de Verde', () => {
  it('añade oliva, oscuro y claro bajo Verde y no los duplica', () => {
    const d = newDoc();
    d.version = 11;
    d.tables.color = d.tables.color.filter((c) => !String(c['name']).startsWith('Verde ') && c['name'] !== 'Turquesa');
    const { doc } = migrateDoc(d);
    const verde = doc.tables.color.find((c) => c['name'] === 'Verde')!;
    const kids = doc.tables.color.filter((c) => c['parent_id'] === verde['id']).map((c) => c['name']);
    expect(kids).toEqual(['Verde oliva', 'Verde oscuro', 'Verde claro', 'Turquesa']);
    expect(new Set(doc.tables.color.map((c) => c['id'])).size).toBe(doc.tables.color.length);
    const again = structuredClone(doc); again.version = 12;
    expect(migrateDoc(again).doc.tables.color.length).toBe(doc.tables.color.length);
  });
});

describe('migración 13: sin Burdeos ni Mostaza', () => {
  const v12 = () => { const d = newDoc(); d.version = 12; d.tables.color.push({ id: 14, name: 'Burdeos', hex: '#6d1f2f', family: 'WARM', is_pattern: 0, parent_id: null, active: 1, sort: 14 }, { id: 17, name: 'Mostaza', hex: '#d1a030', family: 'WARM', is_pattern: 0, parent_id: null, active: 1, sort: 17 }); return d; };
  it('los borra si nadie los usa', () => {
    const { doc } = migrateDoc(v12());
    expect(doc.tables.color.some((c) => ['Burdeos', 'Mostaza'].includes(String(c['name'])))).toBe(false);
  });
  it('los desactiva si una prenda o un objetivo los usa', () => {
    const d = v12();
    d.tables.garment = [{ id: 1, primary_color_id: 14, secondary_color_id: null }];
    d.tables.target = [{ id: 1, type_id: 1, subtype_id: null, desired_qty: 1, colors: '17' }];
    const { doc } = migrateDoc(d);
    expect(doc.tables.color.filter((c) => ['Burdeos', 'Mostaza'].includes(String(c['name']))).map((c) => c['active'])).toEqual([0, 0]);
  });
});

describe('migración 14: Turquesa bajo Verde', () => {
  it('lo añade bajo Verde y no lo duplica', () => {
    const d = newDoc();
    d.version = 13;
    d.tables.color = d.tables.color.filter((c) => c['name'] !== 'Turquesa');
    const { doc } = migrateDoc(d);
    const verde = doc.tables.color.find((c) => c['name'] === 'Verde')!;
    expect(doc.tables.color.filter((c) => c['parent_id'] === verde['id']).map((c) => c['name'])).toEqual(['Verde oliva', 'Verde oscuro', 'Verde claro', 'Turquesa']);
    const again = structuredClone(doc); again.version = 13;
    expect(migrateDoc(again).doc.tables.color.length).toBe(doc.tables.color.length);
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

describe('catálogo de tipos', () => {
  it('migrar un documento v2 deja los mismos tipos y subtipos activos que un documento nuevo', () => {
    const old = newDoc();
    old.version = 2;
    old.tables.garment_type = [{ id: 1, name: 'Ropa interior', category: 'UNDERWEAR', size_system: 'LETTER', active: 1, sort: 1 }];
    old.tables.garment_subtype = [];
    const { doc } = migrateDoc(old);
    const fingerprint = (d: ReturnType<typeof newDoc>) => d.tables.garment_type.filter((t) => t['active'] === 1).flatMap((t) => [
      `${t['category']}/${t['name']}`,
      ...d.tables.garment_subtype.filter((s) => s['type_id'] === t['id'] && s['active'] === 1).map((s) => `${t['category']}/${t['name']}/${s['name']}`),
    ]).sort();
    const fresh = fingerprint(newDoc());
    expect(fingerprint(doc).filter((x) => x.length > 0)).toEqual(fresh.filter((x) => x.length > 0));
  });
});

describe('migración 4: tipo «Gorras»', () => {
  it('añade «Gorras» tras «Gorros» sin tocar lo que había', () => {
    const d = newDoc();
    d.version = 3;
    const gorros = d.tables.garment_type.find((t) => t['name'] === 'Gorros')!;
    d.tables.garment_type = d.tables.garment_type.filter((t) => t['name'] !== 'Gorras');
    d.tables.garment = [{ id: 1, type_id: gorros['id'], subtype_id: null, status: 'ACTIVE' }];
    const { doc, migrated } = migrateDoc(d);
    expect(migrated).toBe(true);
    const names = doc.tables.garment_type.filter((t) => t['category'] === 'ACCESSORY' && t['active'] === 1).sort((a, b) => Number(a['sort']) - Number(b['sort'])).map((t) => t['name']);
    expect(names).toContain('Gorras');
    expect(names.indexOf('Gorras')).toBe(names.indexOf('Gorros') + 1);
    expect(doc.tables.garment_type.find((t) => t['name'] === 'Gorros')!['id']).toBe(gorros['id']); // la prenda sigue enlazada
    expect(migrateDoc({ ...doc, version: 3 }).doc.tables.garment_type.filter((t) => t['name'] === 'Gorras')).toHaveLength(1);
  });
});

describe('migración 5: subtipos con nombre propio', () => {
  it('renombra subtipos y pijamas conservando prendas, y funde «Plumas largo» en «Plumas»', () => {
    const d = newDoc();
    d.version = 4;
    const typeId = (name: string, category: string) => d.tables.garment_type.find((t) => t['name'] === name && t['category'] === category)!['id'];
    const sub = (typeId_: unknown, name: string) => d.tables.garment_subtype.find((s) => s['type_id'] === typeId_ && s['name'] === name)!;
    const plumas = typeId('Acolchado / plumas', 'OUTERWEAR');
    d.tables.garment_subtype.find((s) => s['type_id'] === plumas && s['name'] === 'Plumas')!['name'] = 'Corto';
    d.tables.garment_subtype.push({ id: 999, type_id: plumas as number, name: 'Largo', active: 1, sort: 2 });
    for (const [to, from] of [['Pijama corto', 'Corto'], ['Pijama entretiempo', 'Mixto'], ['Pijama largo fino', 'Largo fino'], ['Pijama largo grueso', 'Largo grueso']]) {
      d.tables.garment_type.find((t) => t['category'] === 'PAJAMAS' && t['name'] === to)!['name'] = from;
    }
    const chino = sub(typeId('Pantalón largo', 'BOTTOM'), 'Pantalón chino'); chino['name'] = 'Chino';
    d.tables.garment = [{ id: 1, type_id: plumas, subtype_id: 999, status: 'ACTIVE' }];
    const { doc } = migrateDoc(d);
    const names = (cat: string) => doc.tables.garment_type.filter((t) => t['category'] === cat && t['active'] === 1).map((t) => t['name']);
    expect(names('PAJAMAS')).toEqual(['Pijama corto', 'Pijama entretiempo', 'Pijama largo fino', 'Pijama largo grueso']);
    const plumasSubs = doc.tables.garment_subtype.filter((s) => s['type_id'] === plumas);
    expect(plumasSubs.map((s) => s['name'])).toEqual(['Plumas']);
    expect(doc.tables.garment[0]['subtype_id']).toBe(plumasSubs[0]['id']);
    expect(doc.tables.garment_subtype.some((s) => s['name'] === 'Pantalón chino' && s['active'] === 1)).toBe(true);
    expect(doc.tables.garment_subtype.some((s) => ['Chino', 'Americana / blazer'].includes(String(s['name'])))).toBe(false);
  });
});

describe('migración 6: bajas eliminadas', () => {
  it('borra las prendas de baja con sus revisiones y temporadas y deja las activas', () => {
    const d = newDoc();
    d.version = 5;
    d.tables.garment = [{ id: 1, status: 'ACTIVE' }, { id: 2, status: 'DISCARDED', discarded_on: '2026-01-01' }];
    d.tables.review = [{ id: 1, garment_id: 1 }, { id: 2, garment_id: 2 }];
    d.tables.garment_season = [{ garment_id: 1, season_id: 1 }, { garment_id: 2, season_id: 1 }];
    const { doc } = migrateDoc(d);
    expect(doc.tables.garment.map((g) => g['id'])).toEqual([1]);
    expect(doc.tables.review.map((r) => r['id'])).toEqual([1]);
    expect(doc.tables.garment_season).toHaveLength(1);
  });
});

describe('migración 7: jersey y sudadera sin subtipos', () => {
  it('quita los subtipos y deja prendas y objetivos en el tipo', () => {
    const d = newDoc();
    d.version = 6;
    const jersey = d.tables.garment_type.find((t) => t['name'] === 'Jersey')!['id'] as number;
    const sudadera = d.tables.garment_type.find((t) => t['name'] === 'Sudadera')!['id'] as number;
    const subs = [jersey, sudadera].flatMap((id) => [
      { id: 9000 + id, type_id: id, name: 'Cuello redondo', active: 1, sort: 1 }, { id: 9100 + id, type_id: id, name: 'Con capucha', active: 1, sort: 2 },
    ]);
    d.tables.garment_subtype.push(...subs);
    d.tables.garment = [{ id: 1, type_id: jersey, subtype_id: 9000 + jersey, status: 'ACTIVE' }];
    d.tables.target = [{ id: 1, type_id: jersey, subtype_id: null, desired_qty: 2 }, { id: 2, type_id: jersey, subtype_id: 9000 + jersey, desired_qty: 3 },
      { id: 3, type_id: sudadera, subtype_id: 9100 + sudadera, desired_qty: 1 }];
    const { doc } = migrateDoc(d);
    expect(doc.tables.garment_subtype.filter((s) => s['type_id'] === jersey || s['type_id'] === sudadera)).toEqual([]);
    expect(doc.tables.garment[0]['subtype_id']).toBeNull();
    expect(doc.tables.target.map((x) => [x['type_id'], x['subtype_id'], x['desired_qty']])).toEqual([[jersey, null, 5], [sudadera, null, 1]]);
  });
});

describe('migración 8: camiseta técnica, pantalón de vestir y chubasquero', () => {
  it('añade lo nuevo sin tocar prendas ni objetivos existentes', () => {
    const d = newDoc();
    d.version = 7;
    const strip = (name: string, category: string) => d.tables.garment_type.find((t) => t['name'] === name && t['category'] === category)!;
    const largo = strip('Pantalón largo', 'BOTTOM')['id'] as number;
    const caz = strip('Cazadora', 'OUTERWEAR')['id'] as number;
    d.tables.garment_type = d.tables.garment_type.filter((t) => t['name'] !== 'Camiseta técnica');
    d.tables.garment_subtype = d.tables.garment_subtype.filter((s) => !['Pantalón de vestir', 'Chubasquero'].includes(String(s['name'])));
    const chino = d.tables.garment_subtype.find((s) => s['type_id'] === largo && s['name'] === 'Pantalón chino')!['id'];
    d.tables.target = [{ id: 1, type_id: largo, subtype_id: chino as number, desired_qty: 3 }];
    const { doc } = migrateDoc(d);
    const names = (id: number) => doc.tables.garment_subtype.filter((s) => s['type_id'] === id).map((s) => s['name']);
    expect(names(largo)).toContain('Pantalón de vestir');
    expect(names(caz)).toContain('Chubasquero');
    expect(doc.tables.garment_type.some((t) => t['name'] === 'Camiseta técnica' && t['category'] === 'SPORT')).toBe(true);
    expect(doc.tables.target.map((x) => [x['type_id'], x['subtype_id'], x['desired_qty']])).toEqual([[largo, chino, 3]]);
  });
});

describe('migración 9: colores pedidos por objetivo', () => {
  it('añade la columna colors vacía a los objetivos existentes', () => {
    const d = newDoc();
    d.version = 8;
    d.tables.target = [{ id: 1, type_id: 1, subtype_id: null, desired_qty: 3 }];
    const { doc } = migrateDoc(d);
    expect(doc.tables.target).toEqual([{ id: 1, type_id: 1, subtype_id: null, desired_qty: 3, colors: '' }]);
  });
});

describe('migración 10: subtipo polar en capa intermedia', () => {
  it('añade «Polar» sin tocar prendas ni objetivos existentes', () => {
    const d = newDoc();
    d.version = 9;
    const capa = d.tables.garment_type.find((t) => t['name'] === 'Capa intermedia')!['id'] as number;
    d.tables.garment_subtype = d.tables.garment_subtype.filter((s) => s['name'] !== 'Polar');
    const cardigan = d.tables.garment_subtype.find((s) => s['type_id'] === capa && s['name'] === 'Cárdigan')!['id'] as number;
    d.tables.garment = [{ id: 1, type_id: capa, subtype_id: cardigan, status: 'ACTIVE' }];
    d.tables.target = [{ id: 1, type_id: capa, subtype_id: cardigan, desired_qty: 2, colors: '' }];
    const { doc } = migrateDoc(d);
    expect(doc.tables.garment_subtype.filter((s) => s['type_id'] === capa).map((s) => s['name'])).toContain('Polar');
    expect(doc.tables.garment.map((g) => g['subtype_id'])).toEqual([cardigan]);
    expect(doc.tables.target.map((x) => [x['subtype_id'], x['desired_qty']])).toEqual([[cardigan, 2]]);
  });
});
