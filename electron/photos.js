'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { nativeImage } = require('electron');
const { PHOTO_FILE } = require('./garments');

const EXTENSIONS = new Set(['.jpg', '.jpeg', '.png']);
const MAX_BYTES = 25 * 1024 * 1024;
const THUMB_WIDTH = 320;

const photosDir = (dataDir) => path.join(dataDir, 'photos');
const thumbName = (file) => file.replace(/\.[a-z]+$/, '-t.jpg');

/** Valida el fichero de origen y devuelve la imagen decodificada. */
function loadSource(src) {
  const ext = path.extname(String(src)).toLowerCase();
  if (!EXTENSIONS.has(ext)) throw new Error('La foto debe ser JPG o PNG');
  const st = fs.statSync(src, { throwIfNoEntry: false });
  if (!st || !st.isFile()) throw new Error('No se encuentra el fichero');
  if (st.size > MAX_BYTES) throw new Error('La foto supera el tamaño máximo (25 MB)');
  const img = nativeImage.createFromPath(src);
  if (img.isEmpty()) throw new Error('No es una imagen válida');
  return { img, ext };
}

const makeThumb = (img) => img.resize({ width: Math.min(THUMB_WIDTH, img.getSize().width), quality: 'good' }).toJPEG(80);

/** Copia la foto a la carpeta de la app y genera su miniatura. Devuelve el nombre de fichero. */
function importPhoto(dataDir, src) {
  const { img, ext } = loadSource(src);
  const dir = photosDir(dataDir);
  fs.mkdirSync(dir, { recursive: true });
  const file = crypto.randomUUID() + (ext === '.jpeg' ? '.jpg' : ext);
  fs.copyFileSync(src, path.join(dir, file));
  fs.writeFileSync(path.join(dir, thumbName(file)), makeThumb(img));
  return file;
}

function deletePhoto(dataDir, file) {
  if (!file || !PHOTO_FILE.test(file)) return;
  for (const f of [file, thumbName(file)]) fs.rmSync(path.join(photosDir(dataDir), f), { force: true });
}

const dataUrl = (buf, mime) => `data:${mime};base64,${buf.toString('base64')}`;

/** Foto guardada (miniatura o completa) como data URL; valida el nombre contra recorridos de ruta. */
function readPhoto(dataDir, file, thumb) {
  if (!PHOTO_FILE.test(String(file))) throw new Error('Nombre de foto no válido');
  const name = thumb ? thumbName(file) : file;
  const buf = fs.readFileSync(path.join(photosDir(dataDir), name));
  return dataUrl(buf, thumb || file.endsWith('.jpg') ? 'image/jpeg' : 'image/png');
}

/** Vista previa de una foto aún no guardada. */
function previewSource(src) {
  return dataUrl(makeThumb(loadSource(src).img), 'image/jpeg');
}

module.exports = { importPhoto, deletePhoto, readPhoto, previewSource, thumbName };
