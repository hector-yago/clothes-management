import { Doc, Row, TABLES, TableName } from './doc';
import { PHOTO_FILE } from './garments';

/**
 * Validación de un documento que viene de fuera (copia, exportación del PC): se trata como dato no fiable.
 * Comprueba forma, tipos, enumerados, fechas e integridad referencial, porque el resto de la app asume que
 * los ids existen.
 */
export const MAX_ROWS_PER_TABLE = 20000;
const MAX_TEXT = 2000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const STAMP = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
const SYSTEMS = ['LETTER', 'NUMERIC_EU', 'SHOE_EU', 'ONE'];

const REFS: Partial<Record<TableName, [string, TableName, boolean][]>> = {
  garment_subtype: [['type_id', 'garment_type', true]],
  garment: [
    ['type_id', 'garment_type', true], ['subtype_id', 'garment_subtype', false], ['primary_color_id', 'color', true],
    ['secondary_color_id', 'color', false], ['size_id', 'size', false], ['condition_id', 'condition', true],
    ['formality_id', 'formality', false], ['disposal_reason_id', 'disposal_reason', false],
  ],
  garment_season: [['garment_id', 'garment', true], ['season_id', 'season', true]],
  review: [['garment_id', 'garment', true], ['condition_id', 'condition', true]],
  target: [['type_id', 'garment_type', true], ['subtype_id', 'garment_subtype', false]],
  outfit_item: [['outfit_id', 'outfit', true], ['garment_id', 'garment', true]],
};
const NO_ID: TableName[] = ['garment_season', 'outfit_item'];
const NAMED: TableName[] = ['garment_type', 'garment_subtype', 'color', 'size', 'condition', 'disposal_reason', 'season', 'formality', 'outfit'];

const fail = (msg: string): never => {
  throw new Error('Datos no válidos: ' + msg);
};

export function validateDoc(doc: Doc): void {
  const ids = {} as Record<TableName, Set<number>>;
  for (const t of TABLES) {
    const rows = doc.tables[t];
    if (!Array.isArray(rows)) fail(`falta la tabla ${t}`);
    if (rows.length > MAX_ROWS_PER_TABLE) fail(`la tabla ${t} tiene demasiadas filas`);
    ids[t] = new Set();
    for (const r of rows) {
      if (!r || typeof r !== 'object' || Array.isArray(r)) fail(`fila no válida en ${t}`);
      for (const [k, v] of Object.entries(r)) {
        if (v !== null && typeof v !== 'string' && typeof v !== 'number') fail(`valor no válido en ${t}.${k}`);
        if (typeof v === 'string' && v.length > MAX_TEXT) fail(`texto demasiado largo en ${t}.${k}`);
        if (typeof v === 'number' && !Number.isFinite(v)) fail(`número no válido en ${t}.${k}`);
      }
      if (!NO_ID.includes(t)) {
        const id = r['id'];
        if (!Number.isInteger(id) || (id as number) < 1) fail(`id no válido en ${t}`);
        if (ids[t].has(id as number)) fail(`id repetido en ${t}`);
        ids[t].add(id as number);
      }
      if (NAMED.includes(t) && (typeof r['name'] !== 'string' || !r['name'].trim())) fail(`falta el nombre en ${t}`);
    }
  }
  const check = (t: TableName, f: (r: Row) => string | null) => {
    for (const r of doc.tables[t]) {
      const err = f(r);
      if (err) fail(`${t}: ${err}`);
    }
  };
  for (const [t, refs] of Object.entries(REFS) as [TableName, [string, TableName, boolean][]][]) {
    check(t, (r) => {
      for (const [col, target, required] of refs) {
        const v = r[col];
        if (v === null || v === undefined) {
          if (required) return `falta ${col}`;
        } else if (!ids[target].has(v as number)) return `${col} apunta a algo que no existe`;
      }
      return null;
    });
  }
  const isDate = (v: unknown) => v === null || v === undefined || (typeof v === 'string' && DATE.test(v));
  check('garment_type', (r) => (SYSTEMS.includes(r['size_system'] as string) ? null : 'sistema de tallas desconocido'));
  check('size', (r) => (SYSTEMS.includes(r['size_system'] as string) ? null : 'sistema de tallas desconocido'));
  check('garment_type', (r) =>
    ['TOP', 'BOTTOM', 'FOOTWEAR', 'UNDERWEAR', 'OUTERWEAR', 'ACCESSORY', 'PAJAMAS', 'SPORT', 'OTHER'].includes(r['category'] as string) ? null : 'categoría desconocida');
  check('color', (r) => (/^#[0-9a-fA-F]{6}$/.test(String(r['hex'])) ? null : 'color sin formato #rrggbb'));
  check('garment', (r) => {
    if (r['status'] !== 'ACTIVE' && r['status'] !== 'DISCARDED') return 'estado de prenda desconocido';
    if (r['status'] === 'DISCARDED' && !r['discarded_on']) return 'una baja necesita fecha';
    if (!isDate(r['acquired_on']) || !isDate(r['discarded_on'])) return 'fecha no válida';
    if (r['photo_path'] !== null && r['photo_path'] !== undefined && !PHOTO_FILE.test(String(r['photo_path']))) return 'nombre de foto no válido';
    if (typeof r['created_at'] !== 'string' || !STAMP.test(r['created_at'])) return 'fecha de alta no válida';
    return null;
  });
  check('review', (r) => (typeof r['reviewed_on'] === 'string' && DATE.test(r['reviewed_on']) ? null : 'fecha de revisión no válida'));
  check('target', (r) => (Number.isInteger(r['desired_qty']) && (r['desired_qty'] as number) >= 0 && (r['desired_qty'] as number) <= 999 ? null : 'cantidad no válida'));
  check('target', (r) => {
    const raw = r['colors'];
    if (raw === undefined || raw === null || raw === '') return null;
    return String(raw).split(',').every((v) => ids.color.has(Number(v))) ? null : 'colors apunta a un color que no existe';
  });
}
