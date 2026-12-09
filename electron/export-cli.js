'use strict';
/**
 * Exporta los datos de la versión de escritorio a un ZIP para importarlo en la PWA (Ajustes → Restaurar o importar).
 * Uso: npm run export:pwa [-- <destino.zip>]   ·   CLOTHES_DB=<ruta a data.db> para usar otra base.
 * No necesita Electron; solo lee la base (no la modifica).
 */
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const db_ = require('./db');
const { writeExport } = require('./export');

const appData = process.env.APPDATA || path.join(os.homedir(), '.config');
const dbFile = process.env.CLOTHES_DB || path.join(appData, 'clothes-management', 'data.db');
if (!fs.existsSync(dbFile)) {
  console.error('No se encuentra la base de datos: ' + dbFile);
  process.exit(1);
}
const day = new Date().toISOString().slice(0, 10);
const dest = path.resolve(process.argv[2] || `armario-exportacion-${day}.zip`);
const db = db_.open(dbFile);
try {
  const r = writeExport(db, path.dirname(dbFile), dest, { appVersion: require('../package.json').version });
  console.log(`Exportación guardada en ${r.path}: ${r.photos} ficheros de fotos, ${(r.bytes / 1048576).toFixed(1)} MB.`);
} finally {
  db.close();
}
