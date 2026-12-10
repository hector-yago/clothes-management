import { Injectable, inject } from '@angular/core';
import { DataService } from './data/data-service';

export type CatalogKey =
  | 'types'
  | 'subtypes'
  | 'colors'
  | 'sizes'
  | 'conditions'
  | 'disposalReasons'
  | 'seasons'
  | 'formalities';

export type CatalogValue = string | number | boolean | null;
/** Fila de un catálogo: campos comunes + los propios de cada catálogo (ver docs/modelo-datos.md). */
export type CatalogRow = { id: number | null; active: boolean; inUse: number } & Record<string, CatalogValue>;

export interface About { appVersion: string; schemaVersion: number; dataPath: string; lastBackupAt: string | null; garments: number; }
export interface BackupResult { path: string; photos: number; bytes: number; createdAt: string; delivery: 'shared' | 'downloaded'; }
export interface RestoreResult { photos: number; createdAt: string; safetyCopy: string; skippedPhotos: number; }
/** Resumen de una copia elegida, antes de confirmar la restauración. */
export interface BackupPreview { source: 'pwa' | 'desktop'; createdAt: string; garments: number; photos: number; appVersion: string; }
export interface StorageStatus {
  /** `true` si el navegador garantiza que no purgará los datos; `null` si no se puede saber. */
  persisted: boolean | null;
  usage: number | null;
  quota: number | null;
  /** Uso por encima del 80 % de la cuota. */
  nearLimit: boolean;
}
export interface Settings { theme: 'light' | 'dark' | 'system'; }

export type Family = 'NEUTRAL' | 'WARM' | 'COOL' | 'EARTH' | null;
export type Category = 'TOP' | 'BOTTOM' | 'FOOTWEAR' | 'UNDERWEAR' | 'OUTERWEAR' | 'ACCESSORY' | 'PAJAMAS' | 'SPORT' | 'OTHER';

export interface GarmentSummary {
  id: number; typeId: number; subtypeId: number | null; primaryColorId: number; secondaryColorId: number | null;
  sizeId: number | null; conditionId: number; formalityId: number | null; acquiredOn: string | null;
  photoPath: string | null; notes: string | null; status: 'ACTIVE' | 'DISCARDED'; discardedOn: string | null;
  disposalReasonId: number | null; createdAt: string; typeName: string; subtypeName: string | null;
  primaryColorName: string; primaryColorHex: string; secondaryColorName: string | null; secondaryColorHex: string | null;
  sizeName: string | null; conditionName: string; conditionUsable: boolean; conditionRank: number;
  formalityName: string | null; formalityRank: number | null; disposalReasonName: string | null; lastReviewOn: string | null; seasonIds: number[];
  typeCategory: Category; primaryColorFamily: Family; primaryColorIsPattern: boolean;
  secondaryColorFamily: Family; secondaryColorIsPattern: boolean | null;
}
export interface Review { id: number; reviewedOn: string; conditionId: number; conditionName: string; notes: string | null; }
export interface GarmentDetail extends GarmentSummary { reviews: Review[]; }
export interface GarmentInput {
  id: number | null; typeId: number | null; subtypeId: number | null; primaryColorId: number | null;
  secondaryColorId: number | null; sizeId: number | null; conditionId: number | null; formalityId: number | null;
  acquiredOn: string | null; notes: string | null; seasonIds: number[];
}
export interface ReviewInput { reviewedOn: string; conditionId: number | null; notes: string | null; }

export interface TargetRow {
  id: number; typeId: number; typeName: string; subtypeId: number | null; subtypeName: string | null;
  desiredQty: number; have: number; unusable: number; missing: number; colors: TargetColor[];
}
/** Color pedido para una de las prendas del objetivo; `covered` si hay una prenda utilizable de ese color principal. */
export interface TargetColor { colorId: number; name: string; hex: string; covered: boolean; }
export interface TargetInput { typeId: number | null; subtypeId: number | null; desiredQty: number | null; }

export interface Bridge {
  about(): Promise<About>;
  getSettings(): Promise<Settings>;
  /** Pide al navegador que no purgue los datos (una vez) y devuelve el estado y el espacio usado. */
  storageStatus(requestPersist?: boolean): Promise<StorageStatus>;
  setSettings(p: Partial<Settings>): Promise<Settings>;
  listCatalog(key: CatalogKey): Promise<CatalogRow[]>;
  saveCatalogItem(key: CatalogKey, item: Partial<CatalogRow>): Promise<number>;
  removeCatalogItem(key: CatalogKey, id: number): Promise<void>;
  listGarments(): Promise<GarmentSummary[]>;
  getGarment(id: number): Promise<GarmentDetail>;
  saveGarment(item: GarmentInput): Promise<number>;
  deleteGarment(id: number): Promise<void>;
  addReview(garmentId: number, input: ReviewInput): Promise<void>;
  removeReview(id: number): Promise<void>;
  listTargets(): Promise<TargetRow[]>;
  addTarget(item: TargetInput): Promise<number>;
  setTargetQty(id: number, qty: number): Promise<void>;
  setTargetColors(id: number, colorIds: number[]): Promise<void>;
  removeTarget(id: number): Promise<void>;
  exportShoppingCsv(): Promise<{ path: string; count: number } | null>;
  createBackup(): Promise<BackupResult | null>;
  /** Elige un fichero de copia (o la exportación del PC), lo valida y devuelve su resumen; no cambia nada. */
  chooseBackup(): Promise<BackupPreview | null>;
  /** Aplica la copia elegida con `chooseBackup` tras guardar una copia automática; vuelve atrás si falla. */
  restoreBackup(): Promise<RestoreResult>;
  cancelBackup(): void;
  saveCsv(defaultName: string, header: string[], rows: (string | number)[][]): Promise<{ path: string; count: number } | null>;
  /** Abre la cámara/fototeca, valida y reduce la foto; devuelve un identificador de foto pendiente (no una ruta). */
  pickPhoto(): Promise<string | null>;
  /** Miniatura (data URL) de una foto pendiente. */
  previewPhoto(pending: string): Promise<string>;
  /** URL (blob:) de una foto guardada; la valida contra nombres no permitidos. */
  getPhoto(file: string, thumb: boolean): Promise<string>;
  /** Guarda la foto pendiente en la prenda; devuelve el nombre del fichero. */
  setPhoto(garmentId: number, pending: string): Promise<string>;
  removePhoto(garmentId: number): Promise<void>;
}

/** Acceso a los datos: en la PWA es el DataService (IndexedDB); mantiene la firma del antiguo puente de escritorio. */
@Injectable({ providedIn: 'root' })
export class Api {
  readonly bridge: Bridge = inject(DataService);
  readonly available = true;
}

export function errorMessage(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  return m.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}
