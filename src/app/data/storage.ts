import { Doc } from './doc';

/** Dónde se guarda el documento. En la app es IndexedDB; en las pruebas, memoria. */
/** Foto guardada: la imagen reducida (1600 px) y su miniatura, como Blob. */
export interface StoredPhoto { full: Blob; thumb: Blob }

export interface DocStorage {
  load(): Promise<Doc | null>;
  save(doc: Doc): Promise<void>;
  putPhoto(name: string, photo: StoredPhoto): Promise<void>;
  getPhoto(name: string): Promise<StoredPhoto | null>;
  deletePhoto(name: string): Promise<void>;
  photoNames(): Promise<string[]>;
  /** Copias automáticas del documento (sin fotos): nombre = `AAAAMMDDHHMMSS-motivo`. */
  putBackup(name: string, doc: Doc): Promise<void>;
  getBackup(name: string): Promise<Doc | null>;
  deleteBackup(name: string): Promise<void>;
  backupNames(): Promise<string[]>;
}

export class MemoryStorage implements DocStorage {
  saved: Doc | null = null;
  saves = 0;
  readonly photos = new Map<string, StoredPhoto>();
  readonly backups = new Map<string, Doc>();
  async load(): Promise<Doc | null> {
    return this.saved ? structuredClone(this.saved) : null;
  }
  async save(doc: Doc): Promise<void> {
    this.saved = structuredClone(doc);
    this.saves++;
  }
  async putPhoto(name: string, photo: StoredPhoto): Promise<void> {
    this.photos.set(name, photo);
  }
  async getPhoto(name: string): Promise<StoredPhoto | null> {
    return this.photos.get(name) ?? null;
  }
  async deletePhoto(name: string): Promise<void> {
    this.photos.delete(name);
  }
  async photoNames(): Promise<string[]> {
    return [...this.photos.keys()].sort();
  }
  async putBackup(name: string, doc: Doc): Promise<void> {
    this.backups.set(name, structuredClone(doc));
  }
  async getBackup(name: string): Promise<Doc | null> {
    const d = this.backups.get(name);
    return d ? structuredClone(d) : null;
  }
  async deleteBackup(name: string): Promise<void> {
    this.backups.delete(name);
  }
  async backupNames(): Promise<string[]> {
    return [...this.backups.keys()].sort();
  }
}

export const DB_NAME = 'clothes-management';
export const DB_VERSION = 2;
const DOC_STORE = 'doc';
const PHOTO_STORE = 'photos';
const BACKUP_STORE = 'backups';
const DOC_KEY = 'main';

const wrap = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Error de IndexedDB'));
  });

const done = (tx: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Error de IndexedDB'));
    tx.onabort = () => reject(tx.error ?? new Error('Transacción cancelada'));
  });

/** Almacén real: un registro `doc/main` con el documento y el almacén `photos` (Blob por nombre). */
export class IdbStorage implements DocStorage {
  private conn: Promise<IDBDatabase> | null = null;

  /** Abre (y crea) la base de datos; reutiliza la conexión. */
  db(): Promise<IDBDatabase> {
    this.conn ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DOC_STORE)) db.createObjectStore(DOC_STORE);
        if (!db.objectStoreNames.contains(PHOTO_STORE)) db.createObjectStore(PHOTO_STORE);
        if (!db.objectStoreNames.contains(BACKUP_STORE)) db.createObjectStore(BACKUP_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('No se pudo abrir el almacenamiento del dispositivo'));
      req.onblocked = () => reject(new Error('El almacenamiento está bloqueado por otra pestaña'));
    });
    return this.conn;
  }

  async load(): Promise<Doc | null> {
    const db = await this.db();
    const v = await wrap<Doc | undefined>(db.transaction(DOC_STORE).objectStore(DOC_STORE).get(DOC_KEY));
    return v ?? null;
  }

  async save(doc: Doc): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(DOC_STORE, 'readwrite');
    tx.objectStore(DOC_STORE).put(doc, DOC_KEY);
    await done(tx);
  }

  async putPhoto(name: string, photo: StoredPhoto): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(PHOTO_STORE, 'readwrite');
    tx.objectStore(PHOTO_STORE).put(photo, name);
    await done(tx);
  }

  async getPhoto(name: string): Promise<StoredPhoto | null> {
    const db = await this.db();
    return (await wrap<StoredPhoto | undefined>(db.transaction(PHOTO_STORE).objectStore(PHOTO_STORE).get(name))) ?? null;
  }

  async deletePhoto(name: string): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(PHOTO_STORE, 'readwrite');
    tx.objectStore(PHOTO_STORE).delete(name);
    await done(tx);
  }

  async photoNames(): Promise<string[]> {
    const db = await this.db();
    return (await wrap<IDBValidKey[]>(db.transaction(PHOTO_STORE).objectStore(PHOTO_STORE).getAllKeys())).map(String).sort();
  }

  async putBackup(name: string, doc: Doc): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(BACKUP_STORE, 'readwrite');
    tx.objectStore(BACKUP_STORE).put(doc, name);
    await done(tx);
  }

  async getBackup(name: string): Promise<Doc | null> {
    const db = await this.db();
    return (await wrap<Doc | undefined>(db.transaction(BACKUP_STORE).objectStore(BACKUP_STORE).get(name))) ?? null;
  }

  async deleteBackup(name: string): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(BACKUP_STORE, 'readwrite');
    tx.objectStore(BACKUP_STORE).delete(name);
    await done(tx);
  }

  async backupNames(): Promise<string[]> {
    const db = await this.db();
    return (await wrap<IDBValidKey[]>(db.transaction(BACKUP_STORE).objectStore(BACKUP_STORE).getAllKeys())).map(String).sort();
  }

  async close(): Promise<void> {
    if (!this.conn) return;
    (await this.conn).close();
    this.conn = null;
  }
}
