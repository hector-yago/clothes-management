'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');
const call = (ch) => (...a) => ipcRenderer.invoke(ch, ...a);

// Arrastrar y soltar una foto: la ruta real solo es accesible desde el preload. Se guarda aquí y
// se avisa a la página con un evento sin datos; la página la recoge con consumeDroppedFile().
let droppedPath = null;
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
  if (!f) return;
  droppedPath = webUtils.getPathForFile(f) || null;
  if (droppedPath) window.dispatchEvent(new Event('cm-file-drop'));
});

contextBridge.exposeInMainWorld('api', {
  about: call('about'),
  getSettings: call('settings:get'),
  setSettings: call('settings:set'),
  listCatalog: call('catalog:list'),
  saveCatalogItem: call('catalog:save'),
  removeCatalogItem: call('catalog:remove'),
  listGarments: call('garment:list'),
  getGarment: call('garment:get'),
  saveGarment: call('garment:save'),
  discardGarment: call('garment:discard'),
  reactivateGarment: call('garment:reactivate'),
  addReview: call('review:add'),
  removeReview: call('review:remove'),
  listTargets: call('target:list'),
  addTarget: call('target:add'),
  setTargetQty: call('target:setQty'),
  removeTarget: call('target:remove'),
  exportShoppingCsv: call('target:exportCsv'),
  saveCsv: call('csv:save'),
  createBackup: call('backup:create'),
  restoreBackup: call('backup:restore'),
  exportForPwa: call('export:pwa'),
  pickPhoto: call('photo:pick'),
  previewPhoto: call('photo:preview'),
  getPhoto: call('photo:get'),
  setPhoto: call('garment:setPhoto'),
  removePhoto: call('garment:removePhoto'),
  consumeDroppedFile: () => {
    const p = droppedPath;
    droppedPath = null;
    return p;
  },
});
