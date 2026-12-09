import type { DiscardInput, GarmentDetail, GarmentInput, GarmentSummary, Review, ReviewInput } from '../api';
import { Doc, Row, TableName, findRow, nextId, nowStamp, today } from './doc';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const PHOTO_FILE = /^[0-9a-f-]{36}\.(jpg|jpeg|png)$/;

const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

function cleanDate(raw: unknown, label: string, required = false): string | null {
  if (raw === undefined || raw === null || raw === '') {
    if (required) throw new Error(`Falta «${label}»`);
    return null;
  }
  const s = String(raw);
  if (!DATE.test(s) || new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) !== s) throw new Error(`«${label}» no es una fecha válida`);
  if (s > today()) throw new Error(`«${label}» no puede ser futura`);
  return s;
}

function cleanText(raw: unknown, label: string, max: number): string | null {
  if (raw === undefined || raw === null) return null;
  const v = String(raw).trim();
  if (v.length > max) throw new Error(`«${label}» no puede superar ${max} caracteres`);
  return v === '' ? null : v;
}

/** El id debe existir y, si cambia respecto a `current`, estar activo. */
function ref(doc: Doc, table: TableName, raw: unknown, label: string, o: { required?: boolean; current?: unknown } = {}): number | null {
  if (raw === undefined || raw === null || raw === '') {
    if (o.required) throw new Error(`Falta «${label}»`);
    return null;
  }
  const id = Number(raw);
  const row = findRow(doc, table, id);
  if (!row) throw new Error(`«${label}» no existe`);
  if (id !== o.current && !row['active']) throw new Error(`«${label}» está desactivado`);
  return id;
}

function mustExist(doc: Doc, id: unknown): Row {
  const g = findRow(doc, 'garment', id);
  if (!g) throw new Error('La prenda ya no existe');
  return g;
}

/** Última revisión (por fecha y, a igualdad, la más reciente). */
function lastReview(doc: Doc, garmentId: number): Row | undefined {
  return doc.tables.review
    .filter((r) => r['garment_id'] === garmentId)
    .sort((a, b) => String(b['reviewed_on']).localeCompare(String(a['reviewed_on'])) || Number(b['id']) - Number(a['id']))[0];
}

/** El estado actual de la prenda es el de su última revisión. */
function syncCondition(doc: Doc, garmentId: number): void {
  const last = lastReview(doc, garmentId);
  if (last) {
    const g = mustExist(doc, garmentId);
    g['condition_id'] = last['condition_id'];
    g['updated_at'] = nowStamp();
  }
}

function insertReview(doc: Doc, garmentId: number, reviewedOn: string, conditionId: number, notes: string | null): void {
  doc.tables.review.push({ id: nextId(doc, 'review'), garment_id: garmentId, reviewed_on: reviewedOn, condition_id: conditionId, notes });
  syncCondition(doc, garmentId);
}

const name = (doc: Doc, table: TableName, id: unknown): Row | undefined => (id === null || id === undefined ? undefined : findRow(doc, table, id));

function summarize(doc: Doc, g: Row): GarmentSummary {
  const t = findRow(doc, 'garment_type', g['type_id'])!;
  const c1 = findRow(doc, 'color', g['primary_color_id'])!;
  const c2 = name(doc, 'color', g['secondary_color_id']);
  const cd = findRow(doc, 'condition', g['condition_id'])!;
  const st = name(doc, 'garment_subtype', g['subtype_id']);
  const sz = name(doc, 'size', g['size_id']);
  const f = name(doc, 'formality', g['formality_id']);
  const dr = name(doc, 'disposal_reason', g['disposal_reason_id']);
  const last = doc.tables.review.filter((r) => r['garment_id'] === g['id']).map((r) => String(r['reviewed_on'])).sort().pop() ?? null;
  const seasonIds = doc.tables.garment_season.filter((s) => s['garment_id'] === g['id']).map((s) => Number(s['season_id'])).sort((a, b) => a - b);
  return {
    id: g['id'] as number, typeId: g['type_id'] as number, subtypeId: num(g['subtype_id']), primaryColorId: g['primary_color_id'] as number,
    secondaryColorId: num(g['secondary_color_id']), sizeId: num(g['size_id']), conditionId: g['condition_id'] as number,
    formalityId: num(g['formality_id']), acquiredOn: (g['acquired_on'] as string | null) ?? null, photoPath: (g['photo_path'] as string | null) ?? null,
    notes: (g['notes'] as string | null) ?? null, status: g['status'] as 'ACTIVE' | 'DISCARDED', discardedOn: (g['discarded_on'] as string | null) ?? null,
    disposalReasonId: num(g['disposal_reason_id']), createdAt: String(g['created_at']), typeName: String(t['name']),
    subtypeName: st ? String(st['name']) : null, primaryColorName: String(c1['name']), primaryColorHex: String(c1['hex']),
    secondaryColorName: c2 ? String(c2['name']) : null, secondaryColorHex: c2 ? String(c2['hex']) : null,
    sizeName: sz ? String(sz['name']) : null, conditionName: String(cd['name']), conditionUsable: !!cd['usable'], conditionRank: cd['rank'] as number,
    formalityName: f ? String(f['name']) : null, formalityRank: f ? (f['rank'] as number) : null, disposalReasonName: dr ? String(dr['name']) : null,
    lastReviewOn: last, seasonIds, typeCategory: t['category'] as GarmentSummary['typeCategory'],
    primaryColorFamily: (c1['family'] as GarmentSummary['primaryColorFamily']) ?? null, primaryColorIsPattern: !!c1['is_pattern'],
    secondaryColorFamily: c2 ? ((c2['family'] as GarmentSummary['secondaryColorFamily']) ?? null) : null,
    secondaryColorIsPattern: c2 ? !!c2['is_pattern'] : null,
  };
}

/** Más recientes primero. */
export function listGarments(doc: Doc): GarmentSummary[] {
  return [...doc.tables.garment].sort((a, b) => Number(b['id']) - Number(a['id'])).map((g) => summarize(doc, g));
}

export function listReviews(doc: Doc, garmentId: number): Review[] {
  return doc.tables.review
    .filter((r) => r['garment_id'] === garmentId)
    .sort((a, b) => String(b['reviewed_on']).localeCompare(String(a['reviewed_on'])) || Number(b['id']) - Number(a['id']))
    .map((r) => ({
      id: r['id'] as number, reviewedOn: String(r['reviewed_on']), conditionId: r['condition_id'] as number,
      conditionName: String(findRow(doc, 'condition', r['condition_id'])!['name']), notes: (r['notes'] as string | null) ?? null,
    }));
}

export function getGarment(doc: Doc, id: unknown): GarmentDetail {
  const g = mustExist(doc, id);
  return { ...summarize(doc, g), reviews: listReviews(doc, g['id'] as number) };
}

/** Alta o edición (muta `doc`; el llamador aporta la copia transaccional). Devuelve el id. */
export function saveGarment(doc: Doc, input: GarmentInput): number {
  if (!input || typeof input !== 'object') throw new Error('Datos no válidos');
  const isNew = input.id === undefined || input.id === null;
  const old = isNew ? null : mustExist(doc, input.id);
  if (old && old['status'] === 'DISCARDED') throw new Error('La prenda está de baja: reactívala para editarla');

  const typeId = ref(doc, 'garment_type', input.typeId, 'Tipo', { required: true, current: old?.['type_id'] })!;
  const type = findRow(doc, 'garment_type', typeId)!;
  const subtypeId = ref(doc, 'garment_subtype', input.subtypeId, 'Subtipo', { current: old?.['subtype_id'] });
  if (subtypeId && findRow(doc, 'garment_subtype', subtypeId)!['type_id'] !== typeId) throw new Error('El subtipo no corresponde al tipo elegido');
  const primary = ref(doc, 'color', input.primaryColorId, 'Color principal', { required: true, current: old?.['primary_color_id'] })!;
  const secondary = ref(doc, 'color', input.secondaryColorId, 'Color secundario', { current: old?.['secondary_color_id'] });
  if (secondary !== null && secondary === primary) throw new Error('El color secundario debe ser distinto del principal');
  const sizeId = ref(doc, 'size', input.sizeId, 'Talla', { current: old?.['size_id'] });
  if (sizeId && findRow(doc, 'size', sizeId)!['size_system'] !== type['size_system']) throw new Error('La talla no corresponde al sistema de tallas del tipo');
  const conditionId = ref(doc, 'condition', input.conditionId, 'Estado', { required: true, current: old?.['condition_id'] })!;
  const formalityId = ref(doc, 'formality', input.formalityId, 'Formalidad', { current: old?.['formality_id'] });
  const acquiredOn = cleanDate(input.acquiredOn, 'Fecha de adquisición');
  const notes = cleanText(input.notes, 'Notas', 500);
  const seasonIds = [...new Set((Array.isArray(input.seasonIds) ? input.seasonIds : []).map(Number))];
  for (const s of seasonIds) ref(doc, 'season', s, 'Temporada', { required: true, current: s });

  const fields = {
    type_id: typeId, subtype_id: subtypeId, primary_color_id: primary, secondary_color_id: secondary, size_id: sizeId,
    condition_id: conditionId, formality_id: formalityId, acquired_on: acquiredOn, notes,
  };
  let id: number;
  if (!old) {
    id = nextId(doc, 'garment');
    const now = nowStamp();
    doc.tables.garment.push({
      id, ...fields, photo_path: null, status: 'ACTIVE', discarded_on: null, disposal_reason_id: null, created_at: now, updated_at: now,
    });
  } else {
    id = old['id'] as number;
    const changedCondition = conditionId !== old['condition_id'];
    Object.assign(old, fields, { updated_at: nowStamp() });
    // Cambiar el estado desde la ficha queda registrado como revisión de hoy (el estado = última revisión).
    if (changedCondition) insertReview(doc, id, today(), conditionId, 'Cambio de estado desde la ficha');
  }
  doc.tables.garment_season = doc.tables.garment_season.filter((s) => s['garment_id'] !== id);
  for (const s of seasonIds) doc.tables.garment_season.push({ garment_id: id, season_id: s });
  return id;
}

export function addReview(doc: Doc, garmentId: unknown, input: ReviewInput): void {
  const g = mustExist(doc, garmentId);
  if (g['status'] === 'DISCARDED') throw new Error('La prenda está de baja');
  const reviewedOn = cleanDate(input?.reviewedOn, 'Fecha de revisión', true)!;
  const conditionId = ref(doc, 'condition', input?.conditionId, 'Estado', { required: true })!;
  const notes = cleanText(input?.notes, 'Notas', 300);
  insertReview(doc, g['id'] as number, reviewedOn, conditionId, notes);
}

export function removeReview(doc: Doc, reviewId: unknown): void {
  const r = findRow(doc, 'review', reviewId);
  if (!r) throw new Error('La revisión ya no existe');
  const g = mustExist(doc, r['garment_id']);
  if (g['status'] === 'DISCARDED') throw new Error('La prenda está de baja');
  doc.tables.review = doc.tables.review.filter((x) => x !== r);
  syncCondition(doc, g['id'] as number);
}

export function discardGarment(doc: Doc, id: unknown, input: DiscardInput): void {
  const g = mustExist(doc, id);
  if (g['status'] === 'DISCARDED') throw new Error('La prenda ya está de baja');
  const discardedOn = cleanDate(input?.discardedOn, 'Fecha de baja', true)!;
  const reasonId = ref(doc, 'disposal_reason', input?.reasonId, 'Motivo', { required: true })!;
  Object.assign(g, { status: 'DISCARDED', discarded_on: discardedOn, disposal_reason_id: reasonId, updated_at: nowStamp() });
}

export function reactivateGarment(doc: Doc, id: unknown): void {
  const g = mustExist(doc, id);
  if (g['status'] !== 'DISCARDED') throw new Error('La prenda no está de baja');
  Object.assign(g, { status: 'ACTIVE', discarded_on: null, disposal_reason_id: null, updated_at: nowStamp() });
}

/** Fija la foto (o la quita con null) y devuelve la anterior para borrarla del almacén. */
export function setGarmentPhoto(doc: Doc, id: unknown, file: string | null): string | null {
  if (file !== null && !PHOTO_FILE.test(String(file))) throw new Error('Nombre de foto no válido');
  const g = mustExist(doc, id);
  const previous = (g['photo_path'] as string | null) ?? null;
  Object.assign(g, { photo_path: file, updated_at: nowStamp() });
  return previous;
}
