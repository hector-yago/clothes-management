import { DOC_VERSION, Doc, TABLES, emptyTables } from './doc';
import { migrateDoc } from './migrations';
import { StoredPhoto } from './storage';
import { validateDoc } from './validate';
import { ZipInput, listZip, readEntry, writeZip } from './zip';

/**
 * Copia de seguridad = ZIP con `export.json` + `photos/*`, el mismo formato que genera la versión de
 * escritorio (docs/formato-exportacion.md). Cualquier fichero que se importe se trata como dato no fiable.
 */
export const BACKUP_FORMAT = 'clothes-management-export';
export const BACKUP_FORMAT_VERSION = 1;
export const DOC_ENTRY = 'export.json';
export const PHOTO_ENTRY = /^photos\/([0-9a-f-]{36})(-t)?\.(jpg|jpeg|png)$/;
const THEMES = ['light', 'dark', 'system'];

export interface BackupInfo { source: 'pwa' | 'desktop'; appVersion: string; exportedAt: string; photos: number; garments: number }
export interface PhotoBytes { full?: Uint8Array; thumb?: Uint8Array }
export interface ParsedBackup { info: BackupInfo; doc: Doc; photos: Map<string, PhotoBytes> }
export interface StoredNamedPhoto extends StoredPhoto { name: string }

export const thumbOf = (name: string): string => name.replace(/\.[a-z]+$/, '-t.jpg');

export async function blobBytes(b: Blob): Promise<Uint8Array> {
  return new Uint8Array(await b.arrayBuffer());
}

/** Construye el ZIP de copia de seguridad a partir del documento y sus fotos. */
export async function buildBackup(doc: Doc, photos: StoredNamedPhoto[], appVersion: string, now = new Date()): Promise<{ bytes: Uint8Array; info: BackupInfo }> {
  const exportedAt = now.toISOString();
  const json = {
    format: BACKUP_FORMAT, formatVersion: BACKUP_FORMAT_VERSION, app: 'clothes-management', source: 'pwa', appVersion,
    docVersion: doc.version, schemaVersion: doc.version, exportedAt,
    settings: { theme: doc.meta['theme'] ?? 'system' },
    photos: photos.flatMap((p) => [thumbOf(p.name), p.name]).sort(),
    tables: doc.tables,
  };
  const entries: ZipInput[] = [{ name: DOC_ENTRY, data: new TextEncoder().encode(JSON.stringify(json)), deflate: true }];
  for (const p of photos) {
    entries.push({ name: 'photos/' + p.name, data: await blobBytes(p.full), deflate: false });
    entries.push({ name: 'photos/' + thumbOf(p.name), data: await blobBytes(p.thumb), deflate: false });
  }
  return {
    bytes: await writeZip(entries),
    info: { source: 'pwa', appVersion, exportedAt, photos: photos.length, garments: doc.tables.garment.length },
  };
}

const notBackup = () => new Error('El fichero no es una copia de seguridad de Armario');

/** Lee, valida y normaliza una copia (propia o de la versión de escritorio). No cambia nada en la app. */
export async function parseBackup(bytes: Uint8Array): Promise<ParsedBackup> {
  const entries = listZip(bytes);
  const docEntry = entries.find((e) => e.name === DOC_ENTRY);
  if (!docEntry) throw notBackup();
  if (entries.some((e) => e.name !== DOC_ENTRY && !PHOTO_ENTRY.test(e.name))) throw new Error('La copia contiene ficheros no reconocidos');

  let json: Record<string, unknown>;
  try {
    json = JSON.parse(new TextDecoder().decode(await readEntry(bytes, docEntry)));
  } catch (e) {
    if (e instanceof SyntaxError) throw notBackup();
    throw e;
  }
  if (!json || typeof json !== 'object' || json['format'] !== BACKUP_FORMAT || json['app'] !== 'clothes-management') throw notBackup();
  if (json['formatVersion'] !== BACKUP_FORMAT_VERSION) throw new Error('Formato de copia no reconocido: actualiza Armario');
  const tablesIn = json['tables'] as Record<string, unknown> | undefined;
  if (!tablesIn || typeof tablesIn !== 'object' || Array.isArray(tablesIn)) throw notBackup();

  const tables = emptyTables();
  for (const t of TABLES) {
    if (!Array.isArray(tablesIn[t])) throw new Error(`Falta la tabla ${t}`);
    tables[t] = tablesIn[t] as never;
  }
  const source = json['source'] === 'pwa' ? 'pwa' : 'desktop';
  const docVersion = source === 'pwa' && Number.isInteger(json['docVersion']) ? (json['docVersion'] as number) : 1;
  if (docVersion > DOC_VERSION) throw new Error('La copia es de una versión más reciente de Armario: actualiza la aplicación');
  const theme = (json['settings'] as { theme?: string } | undefined)?.theme;
  const { doc } = migrateDoc({ version: docVersion, tables, meta: THEMES.includes(theme ?? '') ? { theme } : {} });
  validateDoc(doc);

  const photos = new Map<string, PhotoBytes>();
  for (const e of entries) {
    const m = PHOTO_ENTRY.exec(e.name);
    if (!m) continue;
    const slot = photos.get(m[1]) ?? {};
    const data = await readEntry(bytes, e);
    if (m[2]) slot.thumb = data;
    else slot.full = data;
    photos.set(m[1], slot);
  }
  const listed = json['photos'];
  if (Array.isArray(listed)) {
    for (const n of listed) if (typeof n !== 'string' || !entries.some((e) => e.name === 'photos/' + n)) throw new Error(`Falta la foto ${String(n).slice(0, 60)}`);
  }
  return {
    info: {
      source, appVersion: String(json['appVersion'] ?? '').slice(0, 20),
      exportedAt: typeof json['exportedAt'] === 'string' && !Number.isNaN(Date.parse(json['exportedAt'])) ? json['exportedAt'] : new Date(0).toISOString(),
      photos: [...photos.values()].filter((p) => p.full).length, garments: doc.tables.garment.length,
    },
    doc,
    photos,
  };
}

/** ¿Toca avisar de que hace mucho que no se exporta? Solo si hay datos que perder. */
export function backupDue(lastBackupAt: string | null, hasData: boolean, createdAt: string | null, now = new Date(), days = 14): boolean {
  if (!hasData) return false;
  const ref = Date.parse(lastBackupAt ?? '') || Date.parse((createdAt ?? '').replace(' ', 'T') + 'Z') || 0;
  if (!ref) return true;
  return now.getTime() - ref > days * 86_400_000;
}
