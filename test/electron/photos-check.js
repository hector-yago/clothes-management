'use strict';
// Se ejecuta DENTRO de Electron (npm run test:electron): necesita nativeImage.
const { app } = require('electron');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { nativeImage } = require('electron');
const photos = require('../../electron/photos');

app.whenReady().then(() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-photos-'));
  let code = 0;
  try {
    // Imagen 8x8 generada en memoria (evita ficheros binarios en el repositorio)
    const bmp = nativeImage.createFromBitmap(Buffer.alloc(8 * 8 * 4, 200), { width: 8, height: 8 });
    assert.ok(!bmp.isEmpty(), 'la imagen de prueba debe decodificarse');
    const src = path.join(dir, 'origen.png');
    fs.writeFileSync(src, bmp.toPNG());

    const file = photos.importPhoto(dir, src);
    assert.match(file, /^[0-9a-f-]{36}\.png$/);
    assert.ok(fs.existsSync(path.join(dir, 'photos', file)), 'copia del original');
    assert.ok(fs.existsSync(path.join(dir, 'photos', photos.thumbName(file))), 'miniatura');
    assert.match(photos.readPhoto(dir, file, true), /^data:image\/jpeg;base64,/);
    assert.match(photos.readPhoto(dir, file, false), /^data:image\/png;base64,/);
    assert.match(photos.previewSource(src), /^data:image\/jpeg;base64,/);

    assert.throws(() => photos.readPhoto(dir, '../../secreto.png', false), /no válido/);
    fs.writeFileSync(path.join(dir, 'falsa.png'), 'no soy una imagen');
    assert.throws(() => photos.importPhoto(dir, path.join(dir, 'falsa.png')), /imagen válida/);
    fs.writeFileSync(path.join(dir, 'doc.txt'), 'x');
    assert.throws(() => photos.importPhoto(dir, path.join(dir, 'doc.txt')), /JPG o PNG/);
    assert.throws(() => photos.importPhoto(dir, path.join(dir, 'no-existe.png')), /No se encuentra/);

    photos.deletePhoto(dir, file);
    assert.deepStrictEqual(fs.readdirSync(path.join(dir, 'photos')), []);
    console.log('photos-check: OK');
  } catch (e) {
    console.error('photos-check: FALLO', e);
    code = 1;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    app.exit(code);
  }
});
