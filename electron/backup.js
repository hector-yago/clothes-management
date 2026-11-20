'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { latestSchemaVersion } = require('./db');
const { writeZip, listZip, readEntry } = require('./zip');

/**
 * Copia de seguridad = un ZIP con `data.db` (instantánea coherente), `photos/*` y `backup-info.json`.
 * Se puede abrir con cualquier programa de ZIP para recuperar fotos a mano.
 */
const DB_FILE = 'data.db';
const INFO_FILE = 'backup-info.json';
const PHOTO_ENTRY = /^photos\/[0-9a-f-]{36}(-t)?\.(jpg|jpeg|png)$/;
const FORMAT = 1;
const KEEP_SAFETY_COPIES = 5;
const REQUIRED_TABLES = ['app_meta', 'garment_type', 'garment', 'review', 'target', 'color', 'condition'];

const photoDir = (dataDir) => path.join(dataDir, 'photos');

function listPhotoFiles(dataDir) {
  const dir = photoDir(dataDir);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((n) => PHOTO_ENTRY.test('photos/' + n));
}

/** Crea la copia en `dest`. Usa VACUUM INTO para una instantánea coherente aunque la app esté en uso. */
function createBackup(db, dataDir, dest, { appVersion = '' } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-backup-'));
  try {
    const snapshot = path.join(tmp, 'snapshot.db');
    db.exec(`VACUUM INTO '${snapshot.replace(/'/g, "''")}'`);
    const photos = listPhotoFiles(dataDir);
    const schemaVersion = Number(db.prepare("SELECT value FROM app_meta WHERE key = 'schema_version'").get()?.value ?? 0);
    const info = { app: 'clothes-management', format: FORMAT, appVersion, schemaVersion, createdAt: new Date().toISOString(), photos: photos.length };
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    writeZip(dest, [
      { name: INFO_FILE, data: Buffer.from(JSON.stringify(info, null, 2)), deflate: true },
      { name: DB_FILE, data: () => fs.readFileSync(snapshot), deflate: true },
      ...photos.map((n) => ({ name: 'photos/' + n, data: () => fs.readFileSync(path.join(photoDir(dataDir), n)) })),
    ]);
    return { path: dest, photos: photos.length, bytes: fs.statSync(dest).size, info };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/** Abre el ZIP, comprueba que es una copia de esta aplicación y que solo contiene lo esperado. */
function inspectBackup(zipPath) {
  const entries = listZip(zipPath);
  const byName = new Map(entries.map((e) => [e.name, e]));
  const infoEntry = byName.get(INFO_FILE);
  if (!infoEntry || !byName.has(DB_FILE)) throw new Error('El fichero no es una copia de seguridad de Armario');
  let info;
  try {
    info = JSON.parse(readEntry(zipPath, infoEntry).toString('utf8'));
  } catch {
    throw new Error('El fichero no es una copia de seguridad de Armario');
  }
  if (info?.app !== 'clothes-management' || info.format !== FORMAT) throw new Error('El fichero no es una copia de seguridad de Armario');
  const unknown = entries.filter((e) => e.name !== INFO_FILE && e.name !== DB_FILE && !PHOTO_ENTRY.test(e.name));
  if (unknown.length) throw new Error('La copia contiene ficheros no reconocidos');
  return { entries, info };
}

/** Comprueba que el fichero es una BD SQLite íntegra, de esta aplicación y de una versión que conocemos. */
function verifyDatabase(file) {
  let db;
  try {
    db = new DatabaseSync(file, { readOnly: true });
    if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw new Error('integridad');
    const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name));
    if (!REQUIRED_TABLES.every((t) => tables.has(t))) throw new Error('tablas');
    const v = Number(db.prepare("SELECT value FROM app_meta WHERE key = 'schema_version'").get()?.value);
    if (!Number.isInteger(v) || v < 1) throw new Error('versión');
    if (v > latestSchemaVersion()) {
      throw new Error('La copia es de una versión más reciente de la aplicación: actualiza Armario para restaurarla');
    }
  } catch (e) {
    if (/versión más reciente/.test(e.message)) throw e;
    throw new Error('La base de datos de la copia está dañada o no es de Armario');
  } finally {
    db?.close();
  }
}

const move = (from, to) => fs.existsSync(from) && fs.renameSync(from, to);
const stamp = () => new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);

function pruneSafetyCopies(dir) {
  if (!fs.existsSync(dir)) return;
  const old = fs.readdirSync(dir).filter((n) => /^antes-de-restaurar-\d+\.zip$/.test(n)).sort().reverse().slice(KEEP_SAFETY_COPIES);
  for (const n of old) fs.rmSync(path.join(dir, n), { force: true });
}

/**
 * Restaura una copia. Pasos: validar y extraer a una carpeta temporal → copia automática de lo actual →
 * cerrar la BD → intercambiar ficheros → reabrir. Si algo falla tras cerrar la BD, se devuelven los ficheros
 * originales y se reabre. `close()` y `open()` los aporta quien gestiona la conexión.
 * Devuelve { info, safetyCopy }.
 */
function restoreBackup({ zipPath, dataDir, db, close, open, appVersion = '' }) {
  const { entries, info } = inspectBackup(zipPath);
  const stage = fs.mkdtempSync(path.join(dataDir, '.restaurar-'));
  try {
    fs.mkdirSync(path.join(stage, 'photos'));
    for (const e of entries) {
      if (e.name === INFO_FILE) continue;
      fs.writeFileSync(path.join(stage, e.name), readEntry(zipPath, e));
    }
    verifyDatabase(path.join(stage, DB_FILE));

    const backups = path.join(dataDir, 'backups');
    const safetyCopy = path.join(backups, `antes-de-restaurar-${stamp()}.zip`);
    createBackup(db, dataDir, safetyCopy, { appVersion });
    pruneSafetyCopies(backups);

    close();
    const prev = path.join(dataDir, `.previo-${stamp()}`);
    fs.mkdirSync(prev);
    const live = (n) => path.join(dataDir, n);
    const files = [DB_FILE, DB_FILE + '-wal', DB_FILE + '-shm', 'photos'];
    const restoreOld = () => {
      for (const n of files) {
        fs.rmSync(live(n), { recursive: true, force: true });
        move(path.join(prev, n), live(n));
      }
    };
    try {
      for (const n of files) move(live(n), path.join(prev, n));
      move(path.join(stage, DB_FILE), live(DB_FILE));
      move(path.join(stage, 'photos'), live('photos'));
      open();
    } catch (e) {
      restoreOld();
      fs.rmSync(prev, { recursive: true, force: true });
      open();
      throw new Error('No se pudo restaurar la copia; se han conservado tus datos actuales (' + e.message + ')');
    }
    fs.rmSync(prev, { recursive: true, force: true });
    return { info, safetyCopy };
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}

module.exports = { createBackup, inspectBackup, restoreBackup, verifyDatabase, PHOTO_ENTRY };
