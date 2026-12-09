import { GarmentSummary } from './api';

/** Meses sin revisar a partir de los cuales una prenda activa se marca como «pendiente de revisión». */
export const REVIEW_MONTHS = 6;

const pad = (n: number) => String(n).padStart(2, '0');

/** Fecha local de hoy como AAAA-MM-DD. */
export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Suma meses a una fecha AAAA-MM-DD (ajusta el día al último del mes si hace falta). */
export function addMonths(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const first = new Date(y, m - 1 + n, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return `${first.getFullYear()}-${pad(first.getMonth() + 1)}-${pad(Math.min(d, last))}`;
}

type ReviewFields = Pick<GarmentSummary, 'status' | 'lastReviewOn' | 'acquiredOn' | 'createdAt'>;

/** Prenda activa cuya última referencia (revisión, adquisición o alta) es anterior al plazo. */
export function needsReview(g: ReviewFields, now = today(), months = REVIEW_MONTHS): boolean {
  if (g.status !== 'ACTIVE') return false;
  const reference = g.lastReviewOn ?? g.acquiredOn ?? g.createdAt.slice(0, 10);
  return reference < addMonths(now, -months);
}

/** «Camiseta · Cuello redondo» */
export function garmentTitle(g: Pick<GarmentSummary, 'typeName' | 'subtypeName'>): string {
  return g.subtypeName ? `${g.typeName} · ${g.subtypeName}` : g.typeName;
}

export function colorLabel(g: Pick<GarmentSummary, 'primaryColorName' | 'secondaryColorName'>): string {
  return g.secondaryColorName ? `${g.primaryColorName} / ${g.secondaryColorName}` : g.primaryColorName;
}

/** Estados en escala de estrellas: rango 1 («Nuevo») = 5 ★ … rango 5 («Malo») = 1 ★. */
export function conditionStars(rank: number): string {
  const n = Math.min(5, Math.max(1, 6 - Math.round(rank)));
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

/** Texto para lectores de pantalla de `conditionStars`. */
export function conditionStarsLabel(rank: number): string {
  return `${Math.min(5, Math.max(1, 6 - Math.round(rank)))} de 5 estrellas`;
}
