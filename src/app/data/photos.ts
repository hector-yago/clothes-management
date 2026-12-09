/** Fotos en el navegador: validación, reducción a 1600 px respetando EXIF y miniatura. */
export const MAX_BYTES = 25 * 1024 * 1024;
export const MAX_SIDE = 1600;
export const THUMB_WIDTH = 320;
export const JPEG_QUALITY = 0.85;
export const THUMB_QUALITY = 0.8;

export type ImageKind = 'jpg' | 'png';

/** Tipo real por los primeros bytes (el nombre y el `type` del fichero no son fiables). */
export function detectKind(head: Uint8Array): ImageKind | null {
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'jpg';
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (head.length >= 8 && png.every((b, i) => head[i] === b)) return 'png';
  return null;
}

/** Tamaño reducido para que el lado largo no pase de `max`; nunca amplía. */
export function fitSize(width: number, height: number, max = MAX_SIDE): { width: number; height: number } {
  const long = Math.max(width, height);
  if (long <= max) return { width, height };
  const k = max / long;
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

/** Comprueba tamaño y tipo real; lanza con un mensaje claro. */
export async function validatePhoto(file: Blob): Promise<ImageKind> {
  if (file.size > MAX_BYTES) throw new Error('La foto supera el tamaño máximo (25 MB)');
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const kind = detectKind(head);
  if (!kind) throw new Error('La foto debe ser JPG o PNG');
  return kind;
}

export interface Decoded { width: number; height: number; draw(width: number, height: number): Promise<Blob>; close(): void }

/** Decodifica con la orientación EXIF aplicada (createImageBitmap) y dibuja en un canvas. */
export async function decodeInBrowser(file: Blob): Promise<Decoded> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('No es una imagen válida');
  }
  return {
    width: bmp.width,
    height: bmp.height,
    close: () => bmp.close(),
    draw: (width, height) =>
      new Promise<Blob>((resolve, reject) => {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('El navegador no puede procesar la foto'));
        ctx.fillStyle = '#ffffff'; // un PNG con transparencia se guarda como JPG sobre blanco
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(bmp, 0, 0, width, height);
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo comprimir la foto'))), 'image/jpeg', JPEG_QUALITY);
      }),
  };
}

export interface ProcessedPhoto { full: Blob; thumb: Blob; width: number; height: number }

/** Valida, reduce a 1600 px y genera la miniatura. `decode` es inyectable para las pruebas. */
export async function processPhoto(file: Blob, decode: (f: Blob) => Promise<Decoded> = decodeInBrowser): Promise<ProcessedPhoto> {
  await validatePhoto(file);
  const img = await decode(file);
  try {
    if (!(img.width > 0 && img.height > 0)) throw new Error('No es una imagen válida');
    const full = fitSize(img.width, img.height, MAX_SIDE);
    const thumb = fitSize(img.width, img.height, THUMB_WIDTH);
    return { full: await img.draw(full.width, full.height), thumb: await img.draw(thumb.width, thumb.height), width: full.width, height: full.height };
  } finally {
    img.close();
  }
}

/** Abre el selector del sistema (cámara o fototeca en iPhone). Devuelve null si se cancela. */
export function pickImageFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png';
    input.addEventListener('change', () => resolve(input.files?.[0] ?? null), { once: true });
    input.addEventListener('cancel', () => resolve(null), { once: true });
    input.click();
  });
}

export const newPhotoName = (): string => crypto.randomUUID() + '.jpg';
export const thumbName = (file: string): string => file.replace(/\.[a-z]+$/, '-t.jpg');
