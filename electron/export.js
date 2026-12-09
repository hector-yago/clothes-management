'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { writeZip, listZip, readEntry } = require('./zip');
const { PHOTO_ENTRY } = require('./backup');

/**
 * Exportación para la PWA (ADR 0002): un ZIP con `export.json` (todas las tablas, columnas tal como están
 * en SQLite) y `photos/*`. Formato documentado en docs/formato-exportacion.md.
 */
const EXPORT_FORMAT = 'clothes-management-export';
const EXPORT_VERSION = 1;
const DOC_ENTRY = 'export.json';

/** Tablas exportadas, en orden de inserción (primero las referenciadas). */
const TABLES = [
  'garment_type', 'garment_subtype', 'color', 'size', 'condition', 'disposal_reason', 'season', 'formality',
  'garment', 'garment_season', 'review', 'target', 'outfit', 'outfit_item',
];

function listPhotos(dataDir) {
  const dir = path.join(dataDir, 'photos');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((n) => PHOTO_ENTRY.test('photos/' + n)).sort();
}

/** Documento JSON con todos los datos (sin fotos). */
function buildExportDocument(db, dataDir, { appVersion = '' } = {}) {
  const tables = {};
  for (const t of TABLES) tables[t] = db.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all().map((r) => ({ ...r }));
  const schemaVersion = Number(db.prepare("SELECT value FROM app_meta WHERE key = 'schema_version'").get()?.value ?? 0);
  return {
    format: EXPORT_FORMAT,
    formatVersion: EXPORT_VERSION,
    app: 'clothes-management',
    appVersion,
    schemaVersion,
    exportedAt: new Date().toISOString(),
    settings: { theme: db.prepare("SELECT value FROM app_meta WHERE key = 'theme'").get()?.value ?? 'system' },
    photos: listPhotos(dataDir),
    tables,
  };
}

/** Escribe el ZIP en `dest`. Devuelve { path, bytes, photos, counts }. */
function writeExport(db, dataDir, dest, opts = {}) {
  const doc = buildExportDocument(db, dataDir, opts);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  writeZip(dest, [
    { name: DOC_ENTRY, data: Buffer.from(JSON.stringify(doc)), deflate: true },
    ...doc.photos.map((n) => ({ name: 'photos/' + n, data: () => fs.readFileSync(path.join(dataDir, 'photos', n)) })),
  ]);
  const counts = Object.fromEntries(Object.entries(doc.tables).map(([k, v]) => [k, v.length]));
  return { path: dest, bytes: fs.statSync(dest).size, photos: doc.photos.length, counts, exportedAt: doc.exportedAt };
}

/** Lee y valida un export (también lo usa el test de formato). Lanza si no es válido. */
function readExport(zipPath) {
  const entries = listZip(zipPath);
  const docEntry = entries.find((e) => e.name === DOC_ENTRY);
  if (!docEntry) throw new Error('El fichero no es una exportación de Armario');
  const doc = JSON.parse(readEntry(zipPath, docEntry).toString('utf8'));
  if (doc?.format !== EXPORT_FORMAT || doc.formatVersion !== EXPORT_VERSION) throw new Error('Formato de exportación no reconocido');
  for (const t of TABLES) if (!Array.isArray(doc.tables?.[t])) throw new Error(`Falta la tabla ${t}`);
  const names = new Set(entries.map((e) => e.name));
  if (entries.some((e) => e.name !== DOC_ENTRY && !PHOTO_ENTRY.test(e.name))) throw new Error('La exportación contiene ficheros no reconocidos');
  for (const p of doc.photos) if (!names.has('photos/' + p)) throw new Error(`Falta la foto ${p}`);
  return doc;
}

module.exports = { buildExportDocument, writeExport, readExport, TABLES, EXPORT_FORMAT, EXPORT_VERSION };
