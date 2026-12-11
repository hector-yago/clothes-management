import { DOC_VERSION, Doc, Row, TABLES, nextId, nowStamp } from './doc';
import { CATALOG_V3, CATALOG_V4, CATALOG_V5, CATALOG_V7, CATALOG_V8, CATALOG_V10, TypeDef } from './tree';

/**
 * Migraciones numeradas del documento guardado. Cada cambio de forma del documento añade una entrada
 * nueva (nunca se edita una publicada) con su fixture y su test en migrations.spec.ts.
 */
export interface Migration { to: number; name: string; up(doc: Doc): void }

export const MIGRATIONS: Migration[] = [
  {
    to: 2,
    name: 'tablas completas y fecha de creación',
    up(doc) {
      // Garantiza que existan todas las tablas (un documento importado o antiguo puede no traer las vacías).
      for (const t of TABLES) doc.tables[t] ??= [];
      doc.meta['createdAt'] ??= nowStamp();
    },
  },
  {
    to: 3,
    name: 'catálogo de tipos y subtipos por categoría',
    up(doc) { reconcileCatalog(doc, CATALOG_V3); },
  },
  {
    to: 4,
    name: 'tipo «Gorras» en complementos',
    up(doc) { reconcileCatalog(doc, CATALOG_V4); },
  },
  {
    to: 5,
    name: 'subtipos con nombre propio, pijamas y plumas sin «Largo»',
    up(doc) {
      renameForV5(doc);
      reconcileCatalog(doc, CATALOG_V5);
    },
  },
  {
    to: 6,
    name: 'las prendas dadas de baja se eliminan',
    up(doc) {
      const t = doc.tables;
      const gone = new Set(t.garment.filter((g) => g['status'] === 'DISCARDED').map((g) => g['id']));
      if (!gone.size) return;
      t.garment = t.garment.filter((g) => !gone.has(g['id']));
      t.review = t.review.filter((r) => !gone.has(r['garment_id']));
      t.garment_season = t.garment_season.filter((r) => !gone.has(r['garment_id']));
      t.outfit_item = t.outfit_item.filter((r) => !gone.has(r['garment_id']));
    },
  },
  {
    to: 7,
    name: 'jersey y sudadera sin subtipos',
    up(doc) {
      const t = doc.tables;
      t.garment_type ??= []; t.garment_subtype ??= []; t.garment ??= []; t.target ??= [];
      for (const name of ['Jersey', 'Sudadera']) {
        const ty = t.garment_type.find((r) => r['category'] === 'TOP' && norm(r['name']) === norm(name));
        if (!ty) continue;
        const subIds = new Set(t.garment_subtype.filter((s) => s['type_id'] === ty['id']).map((s) => s['id']));
        if (!subIds.size) continue;
        for (const g of t.garment) if (subIds.has(g['subtype_id'])) g['subtype_id'] = null;
        // Los objetivos de subtipo pasan al tipo, sumándose al del tipo si ya existe.
        for (const x of t.target.filter((r) => r['type_id'] === ty['id'] && subIds.has(r['subtype_id']))) {
          const base = t.target.find((r) => r['type_id'] === ty['id'] && r['subtype_id'] === null);
          if (base) {
            base['desired_qty'] = Number(base['desired_qty']) + Number(x['desired_qty']);
            t.target = t.target.filter((r) => r !== x);
          } else x['subtype_id'] = null;
        }
        t.garment_subtype = t.garment_subtype.filter((s) => !subIds.has(s['id']));
      }
      reconcileCatalog(doc, CATALOG_V7);
    },
  },
  {
    to: 8,
    name: 'camiseta técnica, pantalón de vestir y chubasquero',
    up(doc) { reconcileCatalog(doc, CATALOG_V8); },
  },
  {
    to: 9,
    name: 'colores pedidos por objetivo',
    up(doc) { for (const x of doc.tables.target ?? []) x['colors'] ??= ''; },
  },
  {
    to: 10,
    name: 'subtipo polar en capa intermedia',
    up(doc) { reconcileCatalog(doc, CATALOG_V10); },
  },
  {
    to: 11,
    name: 'colores agrupados: marino, vaquero y claro dentro de Azul',
    up(doc) {
      const colors = doc.tables.color ?? [];
      for (const c of colors) c['parent_id'] ??= null;
      const azul = colors.find((c) => norm(c['name']) === 'azul');
      if (!azul) return;
      for (const name of ['Azul marino', 'Azul vaquero', 'Azul claro']) {
        const c = colors.find((r) => norm(r['name']) === norm(name));
        if (c) c['parent_id'] = azul['id'];
      }
    },
  },
  {
    to: 12,
    name: 'subcolores de Verde: oliva, botella y menta',
    up(doc) {
      const colors = doc.tables.color ?? [];
      const verde = colors.find((c) => norm(c['name']) === 'verde');
      if (!verde) return;
      for (const [name, hex] of [['Verde oliva', '#6b7a2f'], ['Verde botella', '#0f4d33'], ['Verde menta', '#9be3c0']]) {
        const old = colors.find((r) => norm(r['name']) === norm(name));
        if (old) { old['parent_id'] ??= verde['id']; continue; }
        colors.push({
          id: nextId(doc, 'color'), name, hex, family: 'COOL', is_pattern: 0, parent_id: verde['id'] as number,
          active: 1, sort: Math.max(0, ...colors.map((r) => Number(r['sort']))) + 1,
        });
      }
    },
  },
  {
    to: 13,
    name: 'Verde oscuro y claro en vez de botella y menta; sin Burdeos ni Mostaza',
    up(doc) {
      const colors = doc.tables.color ?? [];
      for (const [from, to, hex] of [['Verde botella', 'Verde oscuro', '#1f6b3f'], ['Verde menta', 'Verde claro', '#8fd9a8']]) {
        const c = colors.find((r) => norm(r['name']) === norm(from));
        if (c && !colors.some((r) => norm(r['name']) === norm(to))) { c['name'] = to; c['hex'] = hex; }
      }
      // Lo que ya no está en el catálogo se borra si nadie lo usa (prendas u objetivos) y se desactiva si lo usa.
      const inTargets = (id: unknown) => (doc.tables.target ?? []).some((x) => String(x['colors'] ?? '').split(',').includes(String(id)));
      const inGarments = (id: unknown) => (doc.tables.garment ?? []).some((g) => g['primary_color_id'] === id || g['secondary_color_id'] === id);
      for (const name of ['Burdeos', 'Mostaza']) {
        const c = colors.find((r) => norm(r['name']) === norm(name));
        if (!c) continue;
        if (inGarments(c['id']) || inTargets(c['id'])) c['active'] = 0;
        else doc.tables.color = doc.tables.color.filter((r) => r !== c);
      }
    },
  },
  {
    to: 14,
    name: 'subcolor Turquesa bajo Verde',
    up(doc) {
      const colors = doc.tables.color ?? [];
      const verde = colors.find((c) => norm(c['name']) === 'verde');
      if (!verde) return;
      const old = colors.find((r) => norm(r['name']) === 'turquesa');
      if (old) { old['parent_id'] ??= verde['id']; return; }
      colors.push({
        id: nextId(doc, 'color'), name: 'Turquesa', hex: '#1c9a9a', family: 'COOL', is_pattern: 0, parent_id: verde['id'] as number,
        active: 1, sort: Math.max(0, ...colors.map((r) => Number(r['sort']))) + 1,
      });
    },
  },
];

/** Renombra (para conservar prendas y objetivos) lo que la migración 5 cambia y funde «Plumas largo» en «Plumas». */
function renameForV5(doc: Doc): void {
  const t = doc.tables;
  t.garment_type ??= []; t.garment_subtype ??= []; t.garment ??= []; t.target ??= [];
  const typeOf = (category: string, name: string) => t.garment_type.find((r) => r['category'] === category && norm(r['name']) === norm(name));
  const sub = (typeId: unknown, name: string) => t.garment_subtype.find((r) => r['type_id'] === typeId && norm(r['name']) === norm(name));
  const renameSub = (category: string, type: string, from: string, to: string) => {
    const ty = typeOf(category, type);
    const s = ty && sub(ty['id'], from);
    if (s && !sub(ty['id'], to)) s['name'] = to;
  };
  renameSub('BOTTOM', 'Pantalón largo', 'Chino', 'Pantalón chino');
  renameSub('OUTERWEAR', 'Capa intermedia', 'Americana / blazer', 'Americana');
  const plumas = typeOf('OUTERWEAR', 'Acolchado / plumas');
  const corto = plumas && sub(plumas['id'], 'Corto');
  const largo = plumas && sub(plumas['id'], 'Largo');
  if (corto && !sub(plumas['id'], 'Plumas')) corto['name'] = 'Plumas';
  if (corto && largo) {
    for (const r of [...t.garment, ...t.target]) if (r['subtype_id'] === largo['id']) r['subtype_id'] = corto['id'];
  }
  const pijamas: Record<string, string> = { Corto: 'Pijama corto', Mixto: 'Pijama entretiempo', 'Largo fino': 'Pijama largo fino', 'Largo grueso': 'Pijama largo grueso' };
  for (const [from, to] of Object.entries(pijamas)) {
    const ty = typeOf('PAJAMAS', from);
    if (ty && !typeOf('PAJAMAS', to)) ty['name'] = to;
  }
}

const norm = (s: unknown) => String(s ?? '').trim().toLowerCase();

/**
 * Lleva los tipos y subtipos del documento al catálogo dado: reutiliza por nombre (misma categoría / mismo tipo) para
 * conservar prendas y objetivos, crea lo que falta, y lo que ya no está se borra si nadie lo usa o se desactiva si lo usa.
 * Solo toca las categorías que aparecen en el catálogo.
 */
export function reconcileCatalog(doc: Doc, catalog: TypeDef[]): void {
  const t = doc.tables;
  t.garment_type ??= []; t.garment_subtype ??= []; t.garment ??= []; t.target ??= [];
  const typeUsed = (id: unknown) => t.garment.some((g) => g['type_id'] === id) || t.target.some((x) => x['type_id'] === id);
  const subUsed = (id: unknown) => t.garment.some((g) => g['subtype_id'] === id) || t.target.some((x) => x['subtype_id'] === id);
  const categories = new Set<string>(catalog.map((d) => d.category));
  const keepTypes = new Set<unknown>();
  const keepSubs = new Set<unknown>();

  catalog.forEach((def, i) => {
    let row = t.garment_type.find((r) => r['category'] === def.category && norm(r['name']) === norm(def.name));
    if (!row) {
      row = { id: nextId(doc, 'garment_type'), name: def.name, category: def.category, size_system: def.sizeSystem, active: 1, sort: i + 1 };
      t.garment_type.push(row);
    }
    const typeId = row['id'];
    row['active'] = 1;
    row['sort'] = i + 1;
    if (!t.garment.some((g) => g['type_id'] === typeId)) row['size_system'] = def.sizeSystem;
    keepTypes.add(typeId);
    (def.subtypes ?? []).forEach((name, j) => {
      let sub = t.garment_subtype.find((r) => r['type_id'] === typeId && norm(r['name']) === norm(name));
      if (!sub) {
        sub = { id: nextId(doc, 'garment_subtype'), type_id: typeId as number, name, active: 1, sort: j + 1 };
        t.garment_subtype.push(sub);
      }
      sub['active'] = 1;
      sub['sort'] = j + 1;
      keepSubs.add(sub['id']);
    });
  });

  const inScope = (r: Row) => {
    const type = t.garment_type.find((x) => x['id'] === r['type_id']);
    return !!type && categories.has(String(type['category']));
  };
  const staleSubs = t.garment_subtype.filter((s) => !keepSubs.has(s['id']) && inScope(s));
  for (const s of staleSubs) if (subUsed(s['id'])) s['active'] = 0;
  t.garment_subtype = t.garment_subtype.filter((s) => !staleSubs.includes(s) || subUsed(s['id']));
  const staleTypes = t.garment_type.filter((r) => categories.has(String(r['category'])) && !keepTypes.has(r['id']));
  for (const ty of staleTypes) if (typeUsed(ty['id']) || t.garment_subtype.some((s) => s['type_id'] === ty['id'])) ty['active'] = 0;
  t.garment_type = t.garment_type.filter((r) => !staleTypes.includes(r) || r['active'] === 0);
}

export class DocFormatError extends Error {}

/** Comprueba la forma mínima de un documento leído (de IndexedDB o de un fichero): no es de fiar. */
function assertShape(raw: unknown): asserts raw is Doc {
  const d = raw as Partial<Doc> | null;
  if (!d || typeof d !== 'object' || !Number.isInteger(d.version) || (d.version as number) < 1) {
    throw new DocFormatError('Los datos guardados no tienen un formato reconocido');
  }
  if (!d.tables || typeof d.tables !== 'object' || Array.isArray(d.tables)) throw new DocFormatError('Los datos guardados no tienen un formato reconocido');
  for (const rows of Object.values(d.tables)) {
    if (!Array.isArray(rows)) throw new DocFormatError('Los datos guardados no tienen un formato reconocido');
  }
  if (d.meta === undefined) d.meta = {};
  if (typeof d.meta !== 'object' || d.meta === null || Array.isArray(d.meta)) throw new DocFormatError('Los datos guardados no tienen un formato reconocido');
}

export interface MigrationResult { doc: Doc; from: number; migrated: boolean }

/** Lleva un documento a la versión actual. Lanza si es de una versión más reciente que la app. */
export function migrateDoc(raw: unknown, migrations: Migration[] = MIGRATIONS, target: number = DOC_VERSION): MigrationResult {
  assertShape(raw);
  const doc = structuredClone(raw);
  const from = doc.version;
  if (from > target) throw new DocFormatError('Los datos son de una versión más reciente de Armario: actualiza la aplicación');
  for (const m of [...migrations].sort((a, b) => a.to - b.to)) {
    if (m.to <= doc.version || m.to > target) continue;
    m.up(doc);
    doc.version = m.to;
  }
  return { doc, from, migrated: from !== doc.version };
}
