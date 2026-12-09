import { DOC_VERSION, Doc, TABLES, nowStamp } from './doc';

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
];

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
