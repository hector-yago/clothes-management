'use strict';
const { app, BrowserWindow, ipcMain, nativeTheme, shell, dialog } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const db_ = require('./db');
const g_ = require('./garments');
const t_ = require('./targets');
const csv = require('./csv');
const backup = require('./backup');
const photos = require('./photos');
const pwaExport = require('./export');

// Carpeta de datos fija, independiente del nombre del producto empaquetado.
app.setPath('userData', path.join(app.getPath('appData'), 'clothes-management'));

let db;
let dataDir;
let dbFile;
const THEMES = ['light', 'dark', 'system'];

function settings() {
  return { theme: db_.getMeta(db, 'theme') || 'system' };
}

function about() {
  return {
    appVersion: app.getVersion(),
    schemaVersion: Number(db_.getMeta(db, 'schema_version') || 0),
    dataPath: dataDir,
    lastBackupAt: db_.getMeta(db, 'last_backup_at'),
  };
}

function openDb() {
  db = db_.open(dbFile);
  return db;
}

function applyTheme(t) {
  nativeTheme.themeSource = THEMES.includes(t) ? t : 'system';
}

function registerIpc() {
  const h = (name, fn) => ipcMain.handle(name, (_e, ...args) => fn(...args));
  h('about', () => about());
  h('settings:get', () => settings());
  h('settings:set', (patch) => {
    if (patch && patch.theme !== undefined) {
      if (!THEMES.includes(patch.theme)) throw new Error('Tema no válido');
      db_.setMeta(db, 'theme', patch.theme);
      applyTheme(patch.theme);
    }
    return settings();
  });
  h('catalog:list', (key) => db_.listCatalog(db, String(key)));
  h('catalog:save', (key, item) => db_.saveCatalogItem(db, String(key), item));
  h('catalog:remove', (key, id) => db_.removeCatalogItem(db, String(key), id));

  h('garment:list', () => g_.listGarments(db));
  h('garment:get', (id) => g_.getGarment(db, id));
  h('garment:save', (item) => g_.saveGarment(db, item));
  h('garment:discard', (id, input) => g_.discardGarment(db, id, input));
  h('garment:reactivate', (id) => g_.reactivateGarment(db, id));
  h('review:add', (garmentId, input) => g_.addReview(db, garmentId, input));
  h('review:remove', (id) => g_.removeReview(db, id));

  h('target:list', () => t_.listTargets(db));
  h('target:add', (item) => t_.addTarget(db, item));
  h('target:setQty', (id, qty) => t_.setTargetQty(db, id, qty));
  h('target:remove', (id) => t_.removeTarget(db, id));
  h('target:exportCsv', async () => {
    const r = await dialog.showSaveDialog({
      title: 'Exportar lista de compra',
      defaultPath: 'lista-de-compra.csv',
      filters: [{ name: 'CSV', extensions: ['csv'] }],
    });
    if (r.canceled || !r.filePath) return null;
    const rows = t_.listTargets(db);
    fs.writeFileSync(r.filePath, t_.shoppingCsv(rows), 'utf8');
    return { path: r.filePath, count: rows.filter((x) => x.missing > 0).length };
  });

  h('csv:save', async (defaultName, header, rows) => {
    csv.validateTable(header, rows);
    const r = await dialog.showSaveDialog({
      title: 'Exportar tabla',
      defaultPath: csv.safeFileName(defaultName),
      filters: [{ name: 'CSV', extensions: ['csv'] }],
    });
    if (r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, csv.toCsv(header, rows), 'utf8');
    return { path: r.filePath, count: rows.length };
  });

  h('backup:create', async () => {
    const r = await dialog.showSaveDialog({
      title: 'Crear copia de seguridad',
      defaultPath: `armario-copia-${g_.today()}.zip`,
      filters: [{ name: 'Copia de seguridad (ZIP)', extensions: ['zip'] }],
    });
    if (r.canceled || !r.filePath) return null;
    const res = backup.createBackup(db, dataDir, r.filePath, { appVersion: app.getVersion() });
    db_.setMeta(db, 'last_backup_at', res.info.createdAt);
    return { path: res.path, photos: res.photos, bytes: res.bytes, createdAt: res.info.createdAt };
  });
  h('export:pwa', async () => {
    const r = await dialog.showSaveDialog({
      title: 'Exportar para la PWA',
      defaultPath: `armario-exportacion-${g_.today()}.zip`,
      filters: [{ name: 'Exportación (ZIP)', extensions: ['zip'] }],
    });
    if (r.canceled || !r.filePath) return null;
    const res = pwaExport.writeExport(db, dataDir, r.filePath, { appVersion: app.getVersion() });
    return { path: res.path, photos: res.photos, bytes: res.bytes, createdAt: res.exportedAt };
  });
  h('backup:restore', async () => {
    const r = await dialog.showOpenDialog({
      title: 'Restaurar copia de seguridad',
      filters: [{ name: 'Copia de seguridad (ZIP)', extensions: ['zip'] }],
      properties: ['openFile'],
    });
    if (r.canceled) return null;
    const zipPath = r.filePaths[0];
    const { info } = backup.inspectBackup(zipPath); // se valida antes de preguntar
    const c = await dialog.showMessageBox({
      type: 'warning',
      buttons: ['Restaurar', 'Cancelar'],
      defaultId: 1,
      cancelId: 1,
      title: 'Restaurar copia',
      message: `¿Restaurar la copia del ${new Date(info.createdAt).toLocaleString('es-ES')}?`,
      detail: 'Se reemplazarán TODOS los datos y fotos actuales. Antes se guardará una copia automática de lo que tienes ahora.',
    });
    if (c.response !== 0) return null;
    const res = backup.restoreBackup({ zipPath, dataDir, db, close: () => db.close(), open: openDb, appVersion: app.getVersion() });
    applyTheme(db_.getMeta(db, 'theme'));
    setTimeout(() => BrowserWindow.getAllWindows().forEach((w) => w.reload()), 400);
    return { photos: res.info.photos, createdAt: res.info.createdAt, safetyCopy: res.safetyCopy };
  });

  h('photo:pick', async () => {
    const r = await dialog.showOpenDialog({
      title: 'Elegir foto',
      filters: [{ name: 'Imágenes JPG/PNG', extensions: ['jpg', 'jpeg', 'png'] }],
      properties: ['openFile'],
    });
    return r.canceled ? null : r.filePaths[0];
  });
  h('photo:preview', (src) => photos.previewSource(String(src)));
  h('photo:get', (file, thumb) => photos.readPhoto(dataDir, String(file), !!thumb));
  h('garment:setPhoto', (id, src) => {
    const file = photos.importPhoto(dataDir, String(src));
    try {
      const previous = g_.setGarmentPhoto(db, id, file);
      photos.deletePhoto(dataDir, previous);
    } catch (e) {
      photos.deletePhoto(dataDir, file);
      throw e;
    }
    return file;
  });
  h('garment:removePhoto', (id) => photos.deletePhoto(dataDir, g_.setGarmentPhoto(db, id, null)));
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: 'Armario',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.setMenuBarVisibility(false);
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://') && !url.startsWith(process.env.DEV_URL || 'file://')) e.preventDefault();
  });
  if (process.env.DEV_URL) win.loadURL(process.env.DEV_URL);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'clothes-management', 'browser', 'index.html'));
}

app.whenReady().then(() => {
  dbFile = process.env.CLOTHES_DB || path.join(app.getPath('userData'), 'data.db');
  dataDir = path.dirname(dbFile);
  openDb();
  applyTheme(db_.getMeta(db, 'theme'));
  registerIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
