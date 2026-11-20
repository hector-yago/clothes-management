'use strict';

const MAX_ROWS = 20000;
const MAX_COLS = 20;

/** Celda CSV: comillas dobles escapadas y, ante fórmulas (= + - @), prefijo de apóstrofo. */
function csvCell(v) {
  let s = String(v ?? '').replace(/[\r\n]+/g, ' ');
  if (/^[=+\-@\t]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

/** CSV con `;` y BOM UTF-8 para que Excel lo abra bien en castellano. */
function toCsv(header, rows) {
  return '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n');
}

/** Valida una tabla recibida del renderer (cabecera + filas de valores simples). */
function validateTable(header, rows) {
  const simple = (v) => v === null || ['string', 'number', 'boolean'].includes(typeof v);
  if (!Array.isArray(header) || header.length === 0 || header.length > MAX_COLS || !header.every(simple)) {
    throw new Error('Tabla no válida');
  }
  if (!Array.isArray(rows) || rows.length > MAX_ROWS) throw new Error('Tabla no válida');
  for (const r of rows) {
    if (!Array.isArray(r) || r.length !== header.length || !r.every(simple)) throw new Error('Tabla no válida');
  }
}

/** Nombre de fichero seguro para el cuadro de guardado (sin rutas, solo letras, cifras, espacio . _ -). */
function safeFileName(name, fallback = 'exportacion.csv') {
  const base = String(name ?? '').split(/[\\/]/).pop().replace(/[^\p{L}\p{N} ._-]/gu, '').trim();
  return /^.+\.csv$/i.test(base) ? base : fallback;
}

module.exports = { csvCell, toCsv, validateTable, safeFileName };
