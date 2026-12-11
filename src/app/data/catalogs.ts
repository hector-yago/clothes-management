import { CatalogKey, CatalogRow } from '../api';
import { Doc, Row, TableName, findRow, nextId } from './doc';

const CATEGORIES = ['TOP', 'BOTTOM', 'FOOTWEAR', 'UNDERWEAR', 'OUTERWEAR', 'ACCESSORY', 'PAJAMAS', 'SPORT', 'OTHER'];
const SIZE_SYSTEMS = ['LETTER', 'NUMERIC_EU', 'SHOE_EU', 'ONE'];
const FAMILIES = ['NEUTRAL', 'WARM', 'COOL', 'EARTH'];

type Kind = 'text' | 'int' | 'bool' | 'enum' | 'color' | 'ref';
interface Field { key: string; col: string; kind: Kind; label: string; required?: boolean; values?: string[]; refTable?: TableName }
interface Spec {
  table: TableName;
  fields: Field[];
  /** Orden de la lista: columnas por las que ordenar. */
  order: string[];
  /** Cuántos elementos usan esta fila; en uso solo se desactiva. */
  usage: (doc: Doc, id: number) => number;
  lock?: { fields: string[]; usage: (doc: Doc, id: number) => number };
}

const snake = (k: string) => k.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());
const field = (key: string, kind: Kind, label: string, o: Partial<Field> = {}): Field => ({ key, col: snake(key), kind, label, ...o });
const NAME = field('name', 'text', 'Nombre', { required: true });
const SORT = field('sort', 'int', 'Orden');

const count = (doc: Doc, table: TableName, pred: (r: Row) => boolean) => doc.tables[table].filter(pred).length;
const garmentsOf = (col: string) => (doc: Doc, id: number) => count(doc, 'garment', (g) => g[col] === id);

const CATALOGS: Record<CatalogKey, Spec> = {
  types: {
    table: 'garment_type',
    order: ['sort', 'name'],
    fields: [
      NAME,
      field('category', 'enum', 'Categoría', { required: true, values: CATEGORIES }),
      field('sizeSystem', 'enum', 'Sistema de tallas', { required: true, values: SIZE_SYSTEMS }),
      SORT,
    ],
    usage: (d, id) =>
      garmentsOf('type_id')(d, id) + count(d, 'garment_subtype', (s) => s['type_id'] === id) + count(d, 'target', (x) => x['type_id'] === id),
    lock: { fields: ['sizeSystem'], usage: garmentsOf('type_id') },
  },
  subtypes: {
    table: 'garment_subtype',
    order: ['type_id', 'sort', 'name'],
    fields: [field('typeId', 'ref', 'Tipo', { required: true, refTable: 'garment_type' }), NAME, SORT],
    usage: (d, id) => garmentsOf('subtype_id')(d, id) + count(d, 'target', (x) => x['subtype_id'] === id),
    lock: { fields: ['typeId'], usage: garmentsOf('subtype_id') },
  },
  colors: {
    table: 'color',
    order: ['sort', 'name'],
    fields: [
      NAME,
      field('hex', 'color', 'Color', { required: true }),
      field('parentId', 'ref', 'Color agrupador', { refTable: 'color' }),
      field('family', 'enum', 'Familia', { values: FAMILIES }),
      field('isPattern', 'bool', 'Es patrón'),
      SORT,
    ],
    usage: (d, id) => count(d, 'garment', (g) => g['primary_color_id'] === id || g['secondary_color_id'] === id),
  },
  sizes: {
    table: 'size',
    order: ['size_system', 'sort', 'name'],
    fields: [field('sizeSystem', 'enum', 'Sistema de tallas', { required: true, values: SIZE_SYSTEMS }), NAME, SORT],
    usage: garmentsOf('size_id'),
    lock: { fields: ['sizeSystem'], usage: garmentsOf('size_id') },
  },
  conditions: {
    table: 'condition',
    order: ['rank'],
    fields: [
      NAME,
      field('rank', 'int', 'Gravedad (mayor = peor)', { required: true }),
      field('usable', 'bool', 'Utilizable'),
    ],
    usage: (d, id) => garmentsOf('condition_id')(d, id) + count(d, 'review', (r) => r['condition_id'] === id),
  },
  disposalReasons: {
    table: 'disposal_reason',
    order: ['sort', 'name'],
    fields: [NAME, SORT],
    usage: garmentsOf('disposal_reason_id'),
  },
  seasons: {
    table: 'season',
    order: ['sort', 'name'],
    fields: [NAME, SORT],
    usage: (d, id) => count(d, 'garment_season', (r) => r['season_id'] === id),
  },
  formalities: {
    table: 'formality',
    order: ['rank'],
    fields: [NAME, field('rank', 'int', 'Formalidad (mayor = más formal)', { required: true })],
    usage: garmentsOf('formality_id'),
  },
};

function spec(key: string): Spec {
  if (!Object.hasOwn(CATALOGS, key)) throw new Error('Catálogo no válido');
  return CATALOGS[key as CatalogKey];
}

const cmp = (a: Row, b: Row, cols: string[]): number => {
  for (const c of cols) {
    const x = a[c] ?? '', y = b[c] ?? '';
    const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es');
    if (r) return r;
  }
  return 0;
};

export function listCatalog(doc: Doc, key: string): CatalogRow[] {
  const s = spec(key);
  return [...doc.tables[s.table]]
    .sort((a, b) => cmp(a, b, s.order))
    .map((r) => {
      const row: CatalogRow = { id: r['id'] as number, active: !!r['active'], inUse: s.usage(doc, r['id'] as number) };
      for (const f of s.fields) row[f.key] = f.kind === 'bool' ? !!r[f.col] : r[f.col];
      return row;
    });
}

/** Valida y normaliza el valor de un campo. */
function cleanValue(doc: Doc, f: Field, raw: unknown): string | number | null {
  const empty = raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '');
  if (empty) {
    if (f.required) throw new Error(`Falta «${f.label}»`);
    return f.kind === 'bool' ? 0 : null;
  }
  switch (f.kind) {
    case 'text': {
      const v = String(raw).trim();
      if (v.length > 60) throw new Error(`«${f.label}» no puede superar 60 caracteres`);
      return v;
    }
    case 'int': {
      const n = Number(raw);
      if (!Number.isInteger(n) || n < -9999 || n > 9999) throw new Error(`«${f.label}» debe ser un número entero`);
      return n;
    }
    case 'bool':
      return raw ? 1 : 0;
    case 'enum':
      if (!f.values!.includes(String(raw))) throw new Error(`Valor no válido en «${f.label}»`);
      return String(raw);
    case 'color':
      if (!/^#[0-9a-fA-F]{6}$/.test(String(raw))) throw new Error(`«${f.label}» debe tener formato #rrggbb`);
      return String(raw).toLowerCase();
    case 'ref': {
      if (!findRow(doc, f.refTable!, raw)) throw new Error(`«${f.label}» no existe`);
      return Number(raw);
    }
  }
}

/** Unicidad: el nombre es único (por tipo en subtipos y por sistema en tallas). */
function checkUnique(doc: Doc, s: Spec, values: Record<string, string | number | null>, selfId: number | null): void {
  const scope = s.table === 'garment_subtype' ? ['type_id'] : s.table === 'size' ? ['size_system'] : [];
  const name = String(values['name']).toLowerCase();
  const dup = doc.tables[s.table].some(
    (r) => r['id'] !== selfId && String(r['name']).toLowerCase() === name && scope.every((c) => r[c] === values[c]),
  );
  if (dup) throw new Error('Ya existe un elemento con ese nombre');
}

/** Crea o actualiza (muta `doc`; el llamador aporta la copia transaccional). Devuelve el id. */
export function saveCatalogItem(doc: Doc, key: string, input: Partial<CatalogRow>): number {
  const s = spec(key);
  if (!input || typeof input !== 'object') throw new Error('Datos no válidos');
  const values: Record<string, string | number | null> = {};
  for (const f of s.fields) values[f.col] = cleanValue(doc, f, input[f.key]);
  const active = input.active === undefined ? 1 : input.active ? 1 : 0;
  const isNew = input.id === undefined || input.id === null;
  const hasSort = s.fields.some((f) => f.key === 'sort');

  if (isNew) {
    checkUnique(doc, s, values, null);
    if (hasSort && values['sort'] === null) values['sort'] = doc.tables[s.table].reduce((m, r) => Math.max(m, Number(r['sort'] ?? 0)), 0) + 1;
    const id = nextId(doc, s.table);
    doc.tables[s.table].push({ id, ...values, active });
    return id;
  }
  const id = Number(input.id);
  const old = findRow(doc, s.table, id);
  if (!old) throw new Error('El elemento ya no existe');
  if (s.lock && s.lock.usage(doc, id) > 0) {
    const changed = s.fields.find((f) => s.lock!.fields.includes(f.key) && old[f.col] !== values[f.col]);
    if (changed) throw new Error(`No se puede cambiar «${changed.label}» porque hay prendas que lo usan`);
  }
  if (hasSort && values['sort'] === null) values['sort'] = old['sort'];
  checkUnique(doc, s, values, id);
  Object.assign(old, values, { active });
  return id;
}

export function removeCatalogItem(doc: Doc, key: string, id: unknown): void {
  const s = spec(key);
  const row = findRow(doc, s.table, id);
  if (!row) throw new Error('El elemento ya no existe');
  if (s.usage(doc, row['id'] as number) > 0) throw new Error('Está en uso: desactívalo en lugar de borrarlo');
  doc.tables[s.table] = doc.tables[s.table].filter((r) => r !== row);
}
