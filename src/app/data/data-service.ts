import { Injectable } from '@angular/core';
import type {
  About, BackupPreview, BackupResult, Bridge, RestoreResult, StorageStatus, CatalogKey, CatalogRow, GarmentDetail, GarmentInput, GarmentSummary, ReviewInput, Settings,
  TargetInput, TargetRow,
} from '../api';
import { APP_VERSION } from '../version';
import * as catalogs from './catalogs';
import * as garments from './garments';
import * as targets from './targets';
import { Doc, cloneDoc, newDoc } from './doc';
import { migrateDoc } from './migrations';
import { PHOTO_FILE } from './garments';
import { Decoded, ProcessedPhoto, newPhotoName, pickImageFile, processPhoto, thumbName, validatePhoto } from './photos';
import { ParsedBackup, StoredNamedPhoto, buildBackup, parseBackup } from './backup';
import { MAX_ZIP_BYTES } from './zip';
import { safeFileName, shoppingCsv, toCsv, validateTable } from './csv';
import { Delivery, deliverFile, pickFile } from './files';
import { DocStorage, IdbStorage, StoredPhoto } from './storage';

const THEMES = ['light', 'dark', 'system'];
const KEEP_BACKUPS = 7;
const NEAR_LIMIT = 0.8;

/**
 * Sustituye al antiguo puente de escritorio: mismas firmas que `Bridge`, datos en un documento JSON guardado en
 * IndexedDB. Cada operación se aplica a una copia y solo se confirma (y guarda) si no falla.
 */
@Injectable({ providedIn: 'root' })
export class DataService implements Bridge {
  private doc: Doc | null = null;
  private loading: Promise<Doc> | null = null;
  private storage: DocStorage = new IdbStorage();
  /** Serializa las escrituras para que dos operaciones seguidas no se pisen. */
  private queue: Promise<unknown> = Promise.resolve();
  /** Fotos elegidas y ya reducidas que aún no están en una prenda (identificador → foto). */
  private readonly pending = new Map<string, ProcessedPhoto>();
  /** URL blob: vigentes por foto; se revocan al borrar o cambiar la foto. */
  private readonly urls = new Map<string, string>();
  private picker: () => Promise<Blob | null> = pickImageFile;
  private decoder: ((f: Blob) => Promise<Decoded>) | undefined;
  private filePicker: (accept: string) => Promise<File | null> = pickFile;
  private deliver: (f: File, title: string) => Promise<Delivery | null> = deliverFile;
  /** Copia elegida y validada, pendiente de confirmar la restauración. */
  private chosen: ParsedBackup | null = null;

  /** Solo para pruebas: cambia el almacén y descarta lo cargado. */
  useStorage(storage: DocStorage): void {
    this.storage = storage;
    this.doc = null;
    this.loading = null;
  }

  /** Solo para pruebas: sustituye el selector de ficheros y el decodificador de imágenes. */
  useBrowser(o: {
    pick?: () => Promise<Blob | null>; decode?: (f: Blob) => Promise<Decoded>;
    pickFile?: (accept: string) => Promise<File | null>; deliver?: (f: File, title: string) => Promise<Delivery | null>;
  }): void {
    if (o.pick) this.picker = o.pick;
    if (o.pickFile) this.filePicker = o.pickFile;
    if (o.deliver) this.deliver = o.deliver;
    this.decoder = o.decode;
  }

  private async load(): Promise<Doc> {
    if (this.doc) return this.doc;
    this.loading ??= (async () => {
      const stored = await this.storage.load();
      if (!stored) {
        const fresh = newDoc();
        await this.storage.save(fresh);
        this.doc = fresh;
        return fresh;
      }
      const { doc, from, migrated } = migrateDoc(stored);
      if (migrated) {
        // Copia automática del documento anterior antes de guardar el migrado.
        await this.autoBackup(`antes-de-migrar-v${from}`, stored);
        await this.storage.save(doc);
      }
      this.doc = doc;
      return doc;
    })();
    return this.loading;
  }

  /** Copia automática del documento (sin fotos); conserva las últimas 7. */
  async autoBackup(reason: string, doc?: Doc): Promise<string> {
    const name = `${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}-${reason.replace(/[^a-z0-9-]/gi, '')}`;
    await this.storage.putBackup(name, doc ?? (await this.load()));
    const all = await this.storage.backupNames();
    for (const old of all.slice(0, Math.max(0, all.length - KEEP_BACKUPS))) await this.storage.deleteBackup(old);
    return name;
  }

  /** Lectura: sobre el documento actual, sin modificarlo. */
  protected async read<T>(fn: (doc: Doc) => T): Promise<T> {
    return fn(await this.load());
  }

  /** Escritura atómica: aplica `fn` a una copia, la guarda y solo entonces la hace vigente. */
  protected write<T>(fn: (doc: Doc) => T): Promise<T> {
    const run = async (): Promise<T> => {
      const copy = cloneDoc(await this.load());
      const result = fn(copy);
      await this.storage.save(copy);
      this.doc = copy;
      return result;
    };
    const p = this.queue.then(run, run);
    this.queue = p.catch(() => undefined);
    return p;
  }

  about(): Promise<About> {
    return this.read((d) => ({
      appVersion: APP_VERSION,
      schemaVersion: d.version,
      dataPath: 'Este dispositivo',
      lastBackupAt: d.meta['lastBackupAt'] ?? null,
      garments: d.tables.garment.length,
    }));
  }

  getSettings(): Promise<Settings> {
    return this.read((d) => ({ theme: THEMES.includes(d.meta['theme']) ? (d.meta['theme'] as Settings['theme']) : 'system' }));
  }

  async storageStatus(requestPersist = false): Promise<StorageStatus> {
    const s = typeof navigator === 'undefined' ? undefined : navigator.storage;
    let persisted: boolean | null = null;
    try {
      if (s?.persisted) persisted = await s.persisted();
      if (requestPersist && persisted === false && s?.persist) persisted = await s.persist();
    } catch {
      persisted = null;
    }
    let usage: number | null = null, quota: number | null = null;
    try {
      const e = await s?.estimate?.();
      usage = e?.usage ?? null;
      quota = e?.quota ?? null;
    } catch {
      /* sin estimación */
    }
    return { persisted, usage, quota, nearLimit: usage !== null && !!quota && usage / quota >= NEAR_LIMIT };
  }

  setSettings(p: Partial<Settings>): Promise<Settings> {
    return this.write((d) => {
      if (p?.theme !== undefined) {
        if (!THEMES.includes(p.theme)) throw new Error('Tema no válido');
        d.meta['theme'] = p.theme;
      }
      return { theme: (d.meta['theme'] as Settings['theme']) ?? 'system' };
    });
  }

  listCatalog(key: CatalogKey): Promise<CatalogRow[]> {
    return this.read((d) => catalogs.listCatalog(d, String(key)));
  }
  saveCatalogItem(key: CatalogKey, item: Partial<CatalogRow>): Promise<number> {
    return this.write((d) => catalogs.saveCatalogItem(d, String(key), item));
  }
  removeCatalogItem(key: CatalogKey, id: number): Promise<void> {
    return this.write((d) => catalogs.removeCatalogItem(d, String(key), id));
  }

  listGarments(): Promise<GarmentSummary[]> {
    return this.read((d) => garments.listGarments(d));
  }
  getGarment(id: number): Promise<GarmentDetail> {
    return this.read((d) => garments.getGarment(d, id));
  }
  saveGarment(item: GarmentInput): Promise<number> {
    return this.write((d) => garments.saveGarment(d, item));
  }
  async deleteGarment(id: number): Promise<void> {
    await this.dropPhoto(await this.write((d) => garments.deleteGarment(d, id)));
  }
  addReview(garmentId: number, input: ReviewInput): Promise<void> {
    return this.write((d) => garments.addReview(d, garmentId, input));
  }
  removeReview(id: number): Promise<void> {
    return this.write((d) => garments.removeReview(d, id));
  }

  listTargets(): Promise<TargetRow[]> {
    return this.read((d) => targets.listTargets(d));
  }
  addTarget(item: TargetInput): Promise<number> {
    return this.write((d) => targets.addTarget(d, item));
  }
  setTargetQty(id: number, qty: number): Promise<void> {
    return this.write((d) => targets.setTargetQty(d, id, qty));
  }
  setTargetColors(id: number, colorIds: number[]): Promise<void> {
    return this.write((d) => targets.setTargetColors(d, id, colorIds));
  }
  removeTarget(id: number): Promise<void> {
    return this.write((d) => targets.removeTarget(d, id));
  }

  async pickPhoto(): Promise<string | null> {
    const file = await this.picker();
    if (!file) return null;
    const photo = await processPhoto(file, this.decoder);
    const token = crypto.randomUUID();
    this.pending.set(token, photo);
    while (this.pending.size > 3) this.pending.delete(this.pending.keys().next().value!); // no se acumulan fotos sin usar
    return token;
  }

  async previewPhoto(pending: string): Promise<string> {
    const p = this.pending.get(String(pending));
    if (!p) throw new Error('La foto ya no está disponible: vuelve a elegirla');
    return blobToDataUrl(p.thumb);
  }

  async getPhoto(file: string, thumb: boolean): Promise<string> {
    if (!PHOTO_FILE.test(String(file))) throw new Error('Nombre de foto no válido');
    const key = thumb ? thumbName(file) : file;
    const cached = this.urls.get(key);
    if (cached) return cached;
    const stored = await this.storage.getPhoto(file);
    if (!stored) throw new Error('No se encuentra la foto');
    const url = URL.createObjectURL(thumb ? stored.thumb : stored.full);
    this.urls.set(key, url);
    return url;
  }

  async setPhoto(garmentId: number, pending: string): Promise<string> {
    const p = this.pending.get(String(pending));
    if (!p) throw new Error('La foto ya no está disponible: vuelve a elegirla');
    const name = newPhotoName();
    await this.storage.putPhoto(name, { full: p.full, thumb: p.thumb });
    let previous: string | null;
    try {
      previous = await this.write((d) => garments.setGarmentPhoto(d, garmentId, name));
    } catch (e) {
      await this.storage.deletePhoto(name);
      throw e;
    }
    this.pending.delete(String(pending));
    await this.dropPhoto(previous);
    return name;
  }

  async removePhoto(garmentId: number): Promise<void> {
    await this.dropPhoto(await this.write((d) => garments.setGarmentPhoto(d, garmentId, null)));
  }

  private async dropPhoto(file: string | null): Promise<void> {
    if (!file) return;
    for (const key of [file, thumbName(file)]) {
      const url = this.urls.get(key);
      if (url) URL.revokeObjectURL(url);
      this.urls.delete(key);
    }
    await this.storage.deletePhoto(file);
  }

  async createBackup(): Promise<BackupResult | null> {
    const doc = await this.load();
    const photos: StoredNamedPhoto[] = [];
    for (const g of doc.tables.garment) {
      const name = g['photo_path'];
      if (typeof name !== 'string') continue;
      const stored = await this.storage.getPhoto(name);
      if (stored) photos.push({ name, ...stored });
    }
    const { bytes, info } = await buildBackup(doc, photos, APP_VERSION);
    const fileName = `armario-${info.exportedAt.slice(0, 10)}.zip`;
    const how = await this.deliver(new File([bytes as BlobPart], fileName, { type: 'application/zip' }), 'Copia de Armario');
    if (!how) return null;
    await this.write((d) => {
      d.meta['lastBackupAt'] = info.exportedAt;
    });
    return { path: fileName, photos: info.photos, bytes: bytes.byteLength, createdAt: info.exportedAt, delivery: how };
  }

  async chooseBackup(): Promise<BackupPreview | null> {
    const file = await this.filePicker('.zip,application/zip');
    if (!file) return null;
    if (file.size > MAX_ZIP_BYTES) throw new Error('El fichero es demasiado grande para ser una copia de Armario');
    this.chosen = null;
    const parsed = await parseBackup(new Uint8Array(await file.arrayBuffer()));
    this.chosen = parsed;
    const i = parsed.info;
    return { source: i.source, createdAt: i.exportedAt, garments: i.garments, photos: i.photos, appVersion: i.appVersion };
  }

  cancelBackup(): void {
    this.chosen = null;
  }

  restoreBackup(): Promise<RestoreResult> {
    const run = async (): Promise<RestoreResult> => {
      const chosen = this.chosen;
      if (!chosen) throw new Error('Elige primero un fichero de copia');
      const current = await this.load();
      const safetyCopy = await this.autoBackup('antes-de-restaurar', current);
      const before = new Set(await this.storage.photoNames());
      const added: string[] = [];
      try {
        const { doc, photos, skipped } = await this.prepareRestore(chosen, current);
        for (const [name, p] of photos) {
          await this.storage.putPhoto(name, p);
          if (!before.has(name)) added.push(name);
        }
        await this.storage.save(doc);
        this.doc = doc;
        const keep = new Set(photos.keys());
        for (const old of before) if (!keep.has(old)) await this.dropPhoto(old);
        for (const key of [...this.urls.keys()]) {
          URL.revokeObjectURL(this.urls.get(key)!);
          this.urls.delete(key);
        }
        this.chosen = null;
        return { photos: photos.size, createdAt: chosen.info.exportedAt, safetyCopy, skippedPhotos: skipped };
      } catch (e) {
        // Vuelta atrás: se quitan las fotos nuevas y se deja el documento anterior.
        for (const name of added) await this.storage.deletePhoto(name).catch(() => undefined);
        await this.storage.save(current).catch(() => undefined);
        this.doc = current;
        throw e;
      }
    };
    const p = this.queue.then(run, run);
    this.queue = p.catch(() => undefined);
    return p;
  }

  /** Convierte la copia en documento + fotos listas para guardar. Las de PC se reducen igual que las nuevas. */
  private async prepareRestore(c: ParsedBackup, current: Doc): Promise<{ doc: Doc; photos: Map<string, StoredPhoto>; skipped: number }> {
    const doc = cloneDoc(c.doc);
    const keepMeta = current.meta['lastBackupAt'];
    if (keepMeta) doc.meta['lastBackupAt'] = keepMeta;
    const photos = new Map<string, StoredPhoto>();
    let skipped = 0;
    for (const g of doc.tables.garment) {
      const file = g['photo_path'];
      if (typeof file !== 'string') continue;
      const id = file.replace(/\.[a-z]+$/, '');
      const bytes = c.photos.get(id);
      try {
        if (!bytes?.full) throw new Error('foto ausente');
        const type = file.endsWith('.png') ? 'image/png' : 'image/jpeg';
        const full = new Blob([bytes.full as BlobPart], { type });
        if (c.info.source === 'pwa' && bytes.thumb && file.endsWith('.jpg')) {
          await validatePhoto(full);
          const thumb = new Blob([bytes.thumb as BlobPart], { type: 'image/jpeg' });
          await validatePhoto(thumb);
          photos.set(file, { full, thumb });
        } else {
          const done = await processPhoto(full, this.decoder);
          const name = id + '.jpg';
          photos.set(name, { full: done.full, thumb: done.thumb });
          g['photo_path'] = name;
        }
      } catch {
        g['photo_path'] = null;
        skipped++;
      }
    }
    return { doc, photos, skipped };
  }

  private async deliverCsv(name: string, text: string, title: string): Promise<{ path: string; delivery: Delivery } | null> {
    const how = await this.deliver(new File([text], name, { type: 'text/csv' }), title);
    return how ? { path: name, delivery: how } : null;
  }

  async exportShoppingCsv(): Promise<{ path: string; count: number } | null> {
    const rows = await this.read((d) => targets.listTargets(d));
    const count = rows.filter((r) => r.missing > 0).length;
    const r = await this.deliverCsv('lista-de-compra.csv', shoppingCsv(rows), 'Lista de compra');
    return r ? { path: r.path, count } : null;
  }

  async saveCsv(defaultName: string, header: string[], rows: (string | number)[][]): Promise<{ path: string; count: number } | null> {
    validateTable(header, rows);
    const r = await this.deliverCsv(safeFileName(defaultName), toCsv(header, rows), 'Tabla de Armario');
    return r ? { path: r.path, count: rows.length } : null;
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error('No se pudo leer la foto'));
    r.readAsDataURL(blob);
  });
}
