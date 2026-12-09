import { Injectable } from '@angular/core';
import type {
  About, Bridge, CatalogKey, CatalogRow, DiscardInput, GarmentDetail, GarmentInput, GarmentSummary, ReviewInput, Settings,
  TargetInput, TargetRow,
} from '../api';
import { APP_VERSION } from '../version';
import * as catalogs from './catalogs';
import * as garments from './garments';
import * as targets from './targets';
import { Doc, cloneDoc, newDoc } from './doc';
import { DocStorage, IdbStorage } from './storage';

const THEMES = ['light', 'dark', 'system'];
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

  /** Solo para pruebas: cambia el almacén y descarta lo cargado. */
  useStorage(storage: DocStorage): void {
    this.storage = storage;
    this.doc = null;
    this.loading = null;
  }

  private async load(): Promise<Doc> {
    if (this.doc) return this.doc;
    this.loading ??= (async () => {
      let d = await this.storage.load();
      if (!d) {
        d = newDoc();
        await this.storage.save(d);
      }
      this.doc = d;
      return d;
    })();
    return this.loading;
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

  // Se implementan en las tareas siguientes (T5 fotos, T7 copias y CSV).
  exportShoppingCsv = todo as Bridge['exportShoppingCsv'];
  createBackup = todo as Bridge['createBackup'];
  restoreBackup = todo as Bridge['restoreBackup'];
  exportForPwa = todo as Bridge['exportForPwa'];
  saveCsv = todo as Bridge['saveCsv'];
  pickPhoto = todo as Bridge['pickPhoto'];
  previewPhoto = todo as Bridge['previewPhoto'];
  getPhoto = todo as Bridge['getPhoto'];
  setPhoto = todo as Bridge['setPhoto'];
  removePhoto = todo as Bridge['removePhoto'];
  consumeDroppedFile = todo as Bridge['consumeDroppedFile'];
}
