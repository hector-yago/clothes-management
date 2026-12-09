import { Injectable } from '@angular/core';
import type {
  About, Bridge, StorageStatus, CatalogKey, CatalogRow, DiscardInput, GarmentDetail, GarmentInput, GarmentSummary, ReviewInput, Settings,
  TargetInput, TargetRow,
} from '../api';
import { APP_VERSION } from '../version';
import * as catalogs from './catalogs';
import * as garments from './garments';
import * as targets from './targets';
import { Doc, cloneDoc, newDoc } from './doc';
import { migrateDoc } from './migrations';
import { PHOTO_FILE } from './garments';
import { Decoded, ProcessedPhoto, newPhotoName, pickImageFile, processPhoto, thumbName } from './photos';
import { DocStorage, IdbStorage } from './storage';

const THEMES = ['light', 'dark', 'system'];
const KEEP_BACKUPS = 7;
const NEAR_LIMIT = 0.8;
const todo = (): never => {
  throw new Error('Todavía no disponible en la versión móvil');
};

/**
 * Sustituye al puente de Electron: mismas firmas que `Bridge`, datos en un documento JSON guardado en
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

  /** Solo para pruebas: cambia el almacén y descarta lo cargado. */
  useStorage(storage: DocStorage): void {
    this.storage = storage;
    this.doc = null;
    this.loading = null;
  }

  /** Solo para pruebas: sustituye el selector de ficheros y el decodificador de imágenes. */
  useBrowser(o: { pick?: () => Promise<Blob | null>; decode?: (f: Blob) => Promise<Decoded> }): void {
    if (o.pick) this.picker = o.pick;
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
  discardGarment(id: number, input: DiscardInput): Promise<void> {
    return this.write((d) => garments.discardGarment(d, id, input));
  }
  reactivateGarment(id: number): Promise<void> {
    return this.write((d) => garments.reactivateGarment(d, id));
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

  // Se implementan en las tareas siguientes (T7 copias y CSV).
  exportShoppingCsv = todo as Bridge['exportShoppingCsv'];
  createBackup = todo as Bridge['createBackup'];
  restoreBackup = todo as Bridge['restoreBackup'];
  exportForPwa = todo as Bridge['exportForPwa'];
  saveCsv = todo as Bridge['saveCsv'];
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error('No se pudo leer la foto'));
    r.readAsDataURL(blob);
  });
}
