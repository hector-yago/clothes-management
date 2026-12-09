import { Decoded, MAX_BYTES, decodeInBrowser, detectKind, fitSize, newPhotoName, pickImageFile, processPhoto, thumbName, validatePhoto } from './photos';
import { PHOTO_FILE } from './garments';

const JPG = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const blob = (bytes: number[], type = '') => new Blob([new Uint8Array(bytes)], { type });

function fakeDecoder(width: number, height: number) {
  const draws: [number, number][] = [];
  const state = { closed: false };
  const decode = async (): Promise<Decoded> => ({
    width, height,
    draw: async (w, h) => { draws.push([w, h]); return new Blob(['x'], { type: 'image/jpeg' }); },
    close: () => { state.closed = true; },
  });
  return { decode, draws, state };
}

describe('fotos', () => {
  it('detecta el tipo real por los primeros bytes', () => {
    expect(detectKind(new Uint8Array(JPG))).toBe('jpg');
    expect(detectKind(new Uint8Array(PNG))).toBe('png');
    expect(detectKind(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0]))).toBeNull(); // GIF
    expect(detectKind(new Uint8Array([0xff, 0xd8]))).toBeNull();
    expect(detectKind(new Uint8Array([]))).toBeNull();
  });

  it('reduce el lado largo a 1600 sin deformar y nunca amplía', () => {
    expect(fitSize(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(fitSize(3000, 4000)).toEqual({ width: 1200, height: 1600 });
    expect(fitSize(1600, 900)).toEqual({ width: 1600, height: 900 });
    expect(fitSize(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitSize(10000, 1)).toEqual({ width: 1600, height: 1 });
    expect(fitSize(4000, 3000, 320)).toEqual({ width: 320, height: 240 });
  });

  it('valida tamaño y tipo', async () => {
    expect(await validatePhoto(blob(JPG))).toBe('jpg');
    expect(await validatePhoto(blob(PNG, 'image/png'))).toBe('png');
    await expect(validatePhoto(blob([1, 2, 3, 4, 5, 6, 7, 8], 'image/jpeg'))).rejects.toThrow('JPG o PNG');
    const big = { size: MAX_BYTES + 1, slice: () => blob(JPG) } as unknown as Blob;
    await expect(validatePhoto(big)).rejects.toThrow('25 MB');
    const exact = { size: MAX_BYTES, slice: () => blob(JPG) } as unknown as Blob;
    expect(await validatePhoto(exact)).toBe('jpg');
  });

  it('procesa: foto a 1600 px y miniatura a 320, y libera la imagen', async () => {
    const f = fakeDecoder(4000, 3000);
    const r = await processPhoto(blob(JPG), f.decode);
    expect(f.draws).toEqual([[1600, 1200], [320, 240]]);
    expect([r.width, r.height]).toEqual([1600, 1200]);
    expect(r.full.type).toBe('image/jpeg');
    expect(f.state.closed).toBe(true);
  });

  it('una foto pequeña no se amplía', async () => {
    const f = fakeDecoder(200, 100);
    await processPhoto(blob(PNG), f.decode);
    expect(f.draws).toEqual([[200, 100], [200, 100]]);
  });

  it('rechaza imágenes sin tamaño y no procesa lo no válido', async () => {
    const f = fakeDecoder(0, 0);
    await expect(processPhoto(blob(JPG), f.decode)).rejects.toThrow('imagen válida');
    expect(f.state.closed).toBe(true);
    const g = fakeDecoder(10, 10);
    await expect(processPhoto(blob([0, 0, 0, 0, 0, 0, 0, 0]), g.decode)).rejects.toThrow('JPG o PNG');
    expect(g.draws).toEqual([]);
  });

  it('nombres: uuid.jpg válido y miniatura -t.jpg', () => {
    const n = newPhotoName();
    expect(PHOTO_FILE.test(n)).toBe(true);
    expect(thumbName('a.png')).toBe('a-t.jpg');
    expect(newPhotoName()).not.toBe(n);
  });

  it('el selector devuelve el fichero elegido o null si se cancela', async () => {
    const click = vi.spyOn(HTMLInputElement.prototype, 'click');
    let input!: HTMLInputElement;
    click.mockImplementation(function (this: HTMLInputElement) { input = this; });
    const p = pickImageFile();
    expect(input.type).toBe('file');
    expect(input.accept).toBe('image/jpeg,image/png');
    const file = new File([new Uint8Array(JPG)], 'a.jpg');
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));
    expect(await p).toBe(file);
    const q = pickImageFile();
    input.dispatchEvent(new Event('cancel'));
    expect(await q).toBeNull();
    const r = pickImageFile();
    Object.defineProperty(input, 'files', { value: [] });
    input.dispatchEvent(new Event('change'));
    expect(await r).toBeNull();
    click.mockRestore();
  });

  it('decodeInBrowser: usa la orientación EXIF y avisa si no es imagen', async () => {
    const close = vi.fn();
    const bmp = vi.fn(async () => ({ width: 30, height: 20, close }));
    vi.stubGlobal('createImageBitmap', bmp);
    const d = await decodeInBrowser(blob(JPG));
    expect(bmp).toHaveBeenCalledWith(expect.anything(), { imageOrientation: 'from-image' });
    expect([d.width, d.height]).toEqual([30, 20]);
    d.close();
    expect(close).toHaveBeenCalled();
    const ctx = { fillRect: vi.fn(), drawImage: vi.fn(), fillStyle: '' };
    const canvas = { width: 0, height: 0, getContext: () => ctx, toBlob: (cb: (b: Blob | null) => void, type: string, q: number) => cb(new Blob(['j'], { type: type + q })) };
    vi.spyOn(document, 'createElement').mockReturnValueOnce(canvas as never);
    const out = await d.draw(15, 10);
    expect([canvas.width, canvas.height]).toEqual([15, 10]);
    expect(ctx.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 15, 10);
    expect(ctx.fillStyle).toBe('#ffffff');
    expect(out.type).toBe('image/jpeg0.85');
    vi.spyOn(document, 'createElement').mockReturnValueOnce({ ...canvas, getContext: () => null } as never);
    await expect(d.draw(1, 1)).rejects.toThrow('no puede procesar');
    vi.spyOn(document, 'createElement').mockReturnValueOnce({ ...canvas, toBlob: (cb: (b: Blob | null) => void) => cb(null) } as never);
    await expect(d.draw(1, 1)).rejects.toThrow('comprimir');
    vi.stubGlobal('createImageBitmap', vi.fn(async () => { throw new Error('x'); }));
    await expect(decodeInBrowser(blob(JPG))).rejects.toThrow('imagen válida');
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
});
