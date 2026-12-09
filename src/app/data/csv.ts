export const MAX_ROWS = 20000;
export const MAX_COLS = 20;

export type CsvValue = string | number | boolean | null;

/** Celda CSV: comillas dobles escapadas y, ante fórmulas (= + - @), prefijo de apóstrofo. */
export function csvCell(v: unknown): string {
  let s = String(v ?? '').replace(/[\r\n]+/g, ' ');
  if (/^[=+\-@\t]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

/** CSV con `;` y BOM UTF-8 para que Excel lo abra bien en castellano. */
export function toCsv(header: CsvValue[], rows: CsvValue[][]): string {
  return '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n');
}

/** Valida una tabla (cabecera + filas de valores simples). */
export function validateTable(header: unknown, rows: unknown): void {
  const simple = (v: unknown) => v === null || ['string', 'number', 'boolean'].includes(typeof v);
  if (!Array.isArray(header) || header.length === 0 || header.length > MAX_COLS || !header.every(simple)) throw new Error('Tabla no válida');
  if (!Array.isArray(rows) || rows.length > MAX_ROWS) throw new Error('Tabla no válida');
  for (const r of rows) {
    if (!Array.isArray(r) || r.length !== header.length || !r.every(simple)) throw new Error('Tabla no válida');
  }
}

/** Nombre de fichero seguro (sin rutas, solo letras, cifras, espacio . _ -). */
export function safeFileName(name: unknown, fallback = 'exportacion.csv'): string {
  const base = String(name ?? '').split(/[\\/]/).pop()!.replace(/[^\p{L}\p{N} ._-]/gu, '').trim();
  return /^.+\.csv$/i.test(base) ? base : fallback;
}

/** CSV de la lista de compra: solo lo que falta. */
export function shoppingCsv(rows: { typeName: string; subtypeName: string | null; desiredQty: number; have: number; missing: number }[]): string {
  return toCsv(
    ['Tipo', 'Subtipo', 'Objetivo', 'Tengo', 'Faltan'],
    rows.filter((r) => r.missing > 0).map((r) => [r.typeName, r.subtypeName ?? '', r.desiredQty, r.have, r.missing]),
  );
}
