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

/** Colores en dos niveles para los selectores: cada color agrupador seguido de sus subcolores (con sangría). */
export function colorTree(rows: { id: number | null; active: boolean; [k: string]: unknown }[], keep: (r: { id: number | null; active: boolean }) => boolean = (r) => r.active): { id: number; name: string }[] {
  const shown = rows.filter(keep);
  const ids = new Set(shown.map((r) => r.id));
  const parentOf = (r: { [k: string]: unknown }) => (ids.has(r['parentId'] as number) ? (r['parentId'] as number) : null);
  const out: { id: number; name: string }[] = [];
  for (const r of shown) {
    if (parentOf(r) !== null) continue;
    out.push({ id: r.id as number, name: String(r['name']) });
    for (const k of shown) if (parentOf(k) === r.id) out.push({ id: k.id as number, name: '   ' + String(k['name']) });
  }
  return out;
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

/** Días sin revisión a partir de los cuales una prenda activa sale en «Pendientes de revisar». */
export const PENDING_DAYS = 365;

/** Prenda activa sin revisión (ni, en su defecto, adquisición o alta) en los últimos 365 días. */
export function pendingReview(g: ReviewFields, now = today()): boolean {
  if (g.status !== 'ACTIVE') return false;
  const reference = g.lastReviewOn ?? g.acquiredOn ?? g.createdAt.slice(0, 10);
  const [y, m, d] = now.split('-').map(Number);
  const c = new Date(y, m - 1, d - PENDING_DAYS);
  return reference < `${c.getFullYear()}-${pad(c.getMonth() + 1)}-${pad(c.getDate())}`;
}

/**
 * Vida útil de referencia en años (el extremo alto de la horquilla razonable de uso normal), por «CATEGORÍA|Tipo»
 * y, si el subtipo cambia la cifra, «CATEGORÍA|Tipo|Subtipo». Un tipo ausente no tiene aviso.
 */
export const LIFESPAN_YEARS: Record<string, number> = {
  'TOP|Camiseta': 4, 'TOP|Camiseta|Tirantes / interior': 2, 'TOP|Polo': 5, 'TOP|Camisa': 8, 'TOP|Camisa|Vestir': 7,
  'TOP|Jersey': 8, 'TOP|Sudadera': 6,
  'OUTERWEAR|Capa intermedia': 10, 'OUTERWEAR|Capa intermedia|Cárdigan': 7, 'OUTERWEAR|Capa intermedia|Sobrecamisa': 7, 'OUTERWEAR|Capa intermedia|Polar': 8,
  'OUTERWEAR|Cazadora': 20, 'OUTERWEAR|Cazadora|Vaquera': 15, 'OUTERWEAR|Cazadora|Bomber': 8, 'OUTERWEAR|Cazadora|Técnica / cortavientos': 7, 'OUTERWEAR|Cazadora|Chubasquero': 6,
  'OUTERWEAR|Abrigo': 15, 'OUTERWEAR|Abrigo|Trenca': 10, 'OUTERWEAR|Abrigo|Parka': 10, 'OUTERWEAR|Acolchado / plumas': 10,
  'UNDERWEAR|Calcetines': 4, 'UNDERWEAR|Calcetines|Invisibles': 2, 'UNDERWEAR|Calcetines|Tobilleros': 2, 'UNDERWEAR|Calcetines|Clásicos': 3, 'UNDERWEAR|Calzoncillos': 3,
  'FOOTWEAR|Zapatillas': 4, 'FOOTWEAR|Zapatillas|Deporte': 3, 'FOOTWEAR|Zapatos': 10, 'FOOTWEAR|Botas': 8, 'FOOTWEAR|Sandalias': 5, 'FOOTWEAR|Chanclas': 3,
  'ACCESSORY|Cinturones': 10, 'ACCESSORY|Corbatas': 15, 'ACCESSORY|Pañuelos': 10, 'ACCESSORY|Guantes': 6, 'ACCESSORY|Bragas': 4, 'ACCESSORY|Gorros': 8,
  'ACCESSORY|Gorras': 6, 'ACCESSORY|Mochilas': 10, 'ACCESSORY|Gafas de sol': 6, 'ACCESSORY|Relojes': 25,
  'BOTTOM|Pantalón corto': 6, 'BOTTOM|Pantalón largo': 10, 'BOTTOM|Pantalón largo|Vaquero largo': 8, 'BOTTOM|Pantalón largo|Pantalón chino': 6,
  'PAJAMAS|Pijama corto': 4, 'PAJAMAS|Pijama entretiempo': 4, 'PAJAMAS|Pijama largo fino': 4, 'PAJAMAS|Pijama largo grueso': 4,
  'SPORT|Chándal': 5, 'SPORT|Bañadores': 3, 'SPORT|Pantalón corto': 4, 'SPORT|Camiseta técnica': 4,
};

type LifespanFields = Pick<GarmentSummary, 'status' | 'acquiredOn' | 'typeCategory' | 'typeName' | 'subtypeName' | 'conditionRank'>;

/** Años de vida útil de referencia de la prenda (el subtipo manda sobre el tipo); null si no hay cifra. */
export function lifespanYears(g: Pick<LifespanFields, 'typeCategory' | 'typeName' | 'subtypeName'>): number | null {
  const base = `${g.typeCategory}|${g.typeName}`;
  return (g.subtypeName ? LIFESPAN_YEARS[`${base}|${g.subtypeName}`] : undefined) ?? LIFESPAN_YEARS[base] ?? null;
}

/** Prenda activa con fecha de adquisición cuya antigüedad supera la vida útil de su tipo (o subtipo); nunca en las de 5 ★ (a menudo sin estrenar). */
export function pastLifespan(g: LifespanFields, now = today()): boolean {
  if (g.status !== 'ACTIVE' || !g.acquiredOn || starCount(g.conditionRank) === 5) return false;
  const years = lifespanYears(g);
  return years !== null && g.acquiredOn < addMonths(now, -12 * years);
}

/** Mal estado: 1 o 2 estrellas, o prenda que ha superado su vida útil. */
export function badCondition(g: LifespanFields, now = today()): boolean {
  return starCount(g.conditionRank) <= 2 || pastLifespan(g, now);
}

export type ActionTag ='Tirar' | 'Donar' | 'Sustituir';

/** Estrellas (1–5) de un rango de estado. */
export function starCount(rank: number): number {
  return Math.min(5, Math.max(1, 6 - Math.round(rank)));
}

/**
 * Etiqueta de acción según estrellas: 1★ → Tirar; ropa interior ≤ 2★ → Tirar; resto con 2★ → Donar si no es
 * necesaria o Sustituir si lo es. `needed` es null si el tipo no tiene objetivos (no se sabe: no hay Donar/Sustituir).
 */
export function actionTag(g: Pick<GarmentSummary, 'status' | 'conditionRank' | 'typeCategory'>, needed: boolean | null): ActionTag | null {
  if (g.status !== 'ACTIVE') return null;
  const stars = starCount(g.conditionRank);
  if (stars === 1) return 'Tirar';
  if (stars !== 2) return null;
  if (g.typeCategory === 'UNDERWEAR') return 'Tirar';
  if (needed === null) return null;
  return needed ? 'Sustituir' : 'Donar';
}
