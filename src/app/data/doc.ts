import { SEED } from './seed';

/** Una fila: columnas en snake_case, igual que el formato de exportación (docs/formato-exportacion.md). */
export type Row = Record<string, string | number | null>;

export const TABLES = [
  'garment_type', 'garment_subtype', 'color', 'size', 'condition', 'disposal_reason', 'season', 'formality',
  'garment', 'garment_season', 'review', 'target', 'outfit', 'outfit_item',
] as const;
export type TableName = (typeof TABLES)[number];

/** Versión del documento guardado en IndexedDB. Cada cambio de forma exige una migración nueva (migrations.ts). */
export const DOC_VERSION = 11;

/** Documento completo de la aplicación: se guarda entero (JSON) y las fotos aparte como Blob. */
export interface Doc {
  version: number;
  tables: Record<TableName, Row[]>;
  /** Claves sueltas: theme, lastBackupAt, lastExportAt… */
  meta: Record<string, string>;
}

export function emptyTables(): Record<TableName, Row[]> {
  return Object.fromEntries(TABLES.map((t) => [t, [] as Row[]])) as Record<TableName, Row[]>;
}

/** Documento nuevo con los datos semilla (catálogos iniciales). */
export function newDoc(): Doc {
  const tables = emptyTables();
  for (const [t, rows] of Object.entries(SEED)) tables[t as TableName] = rows.map((r) => ({ ...r }));
  return { version: DOC_VERSION, tables, meta: {} };
}

export function nextId(doc: Doc, table: TableName): number {
  return doc.tables[table].reduce((m, r) => Math.max(m, Number(r['id'] ?? 0)), 0) + 1;
}

export function findRow(doc: Doc, table: TableName, id: unknown): Row | undefined {
  const n = Number(id);
  return Number.isInteger(n) ? doc.tables[table].find((r) => r['id'] === n) : undefined;
}

/** Copia profunda para aplicar una operación de forma atómica (si falla, el original queda intacto). */
export function cloneDoc(doc: Doc): Doc {
  return structuredClone(doc);
}

/** Fecha y hora actuales como en SQLite: `AAAA-MM-DD HH:MM:SS` (UTC). */
export function nowStamp(): string {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

/** Fecha local de hoy `AAAA-MM-DD`. */
export function today(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
