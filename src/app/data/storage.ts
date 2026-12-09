import { Doc } from './doc';

/** Dónde se guarda el documento. En la app es IndexedDB; en las pruebas, memoria. */
export interface DocStorage {
  load(): Promise<Doc | null>;
  save(doc: Doc): Promise<void>;
}

export class MemoryStorage implements DocStorage {
  saved: Doc | null = null;
  saves = 0;
  async load(): Promise<Doc | null> {
    return this.saved ? structuredClone(this.saved) : null;
  }
  async save(doc: Doc): Promise<void> {
    this.saved = structuredClone(doc);
    this.saves++;
  }
}

export const DB_NAME = 'clothes-management';
export const DB_VERSION = 1;
const DOC_STORE = 'doc';
const PHOTO_STORE = 'photos';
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

  async close(): Promise<void> {
    if (!this.conn) return;
    (await this.conn).close();
    this.conn = null;
  }
}
