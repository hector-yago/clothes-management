import { GarmentSummary } from './api';
import { badCondition, conditionStars, needsReview } from './garment-utils';

export type StatusFilter = 'ACTIVE' | 'DISCARDED' | 'ALL';

export interface StatsFilter {
  status: StatusFilter;
  typeId: number | null;
  subtypeId: number | null;
  colorId: number | null;
  conditionId: number | null;
  sizeId: number | null;
  seasonId: number | null;
  /** Año de adquisición; `'none'` = prendas sin fecha. */
  year: number | 'none' | null;
}

export const emptyFilter = (): StatsFilter => ({
  status: 'ACTIVE', typeId: null, subtypeId: null, colorId: null, conditionId: null, sizeId: null, seasonId: null, year: null,
});

/** ¿Hay algún filtro distinto del valor por defecto? */
export const isFiltered = (f: StatsFilter): boolean => JSON.stringify(f) !== JSON.stringify(emptyFilter());

export const yearOf = (g: Pick<GarmentSummary, 'acquiredOn'>): number | null => (g.acquiredOn ? Number(g.acquiredOn.slice(0, 4)) : null);

export function applyFilter(list: GarmentSummary[], f: StatsFilter): GarmentSummary[] {
  return list.filter(
    (g) =>
      (f.status === 'ALL' || g.status === f.status) &&
      (f.typeId === null || g.typeId === f.typeId) &&
      (f.subtypeId === null || g.subtypeId === f.subtypeId) &&
      (f.colorId === null || g.primaryColorId === f.colorId || g.secondaryColorId === f.colorId) &&
      (f.conditionId === null || g.conditionId === f.conditionId) &&
      (f.sizeId === null || g.sizeId === f.sizeId) &&
      (f.seasonId === null || g.seasonIds.includes(f.seasonId)) &&
      (f.year === null || (f.year === 'none' ? g.acquiredOn === null : yearOf(g) === f.year)),
  );
}

export interface Bucket {
  key: string | number;
  label: string;
  count: number;
  /** Color real de la prenda, solo como identificador junto al nombre. */
  swatch?: string | null;
  note?: string;
}

const byLabel = (a: Bucket, b: Bucket) => b.count - a.count || a.label.localeCompare(b.label, 'es');

function group(list: GarmentSummary[], key: (g: GarmentSummary) => string | number, make: (g: GarmentSummary) => Omit<Bucket, 'key' | 'count'>): Bucket[] {
  const map = new Map<string | number, Bucket>();
  for (const g of list) {
    const k = key(g);
    const b = map.get(k);
    if (b) b.count++;
    else map.set(k, { key: k, count: 1, ...make(g) });
  }
  return [...map.values()];
}

export const byType = (list: GarmentSummary[]): Bucket[] =>
  group(list, (g) => g.typeId, (g) => ({ label: g.typeName })).sort(byLabel);

/** Cuenta por color principal (el secundario solo interviene al filtrar). */
export const byColor = (list: GarmentSummary[]): Bucket[] =>
  group(list, (g) => g.primaryColorId, (g) => ({ label: g.primaryColorName, swatch: g.primaryColorHex })).sort(byLabel);

/** Ordenado de mejor a peor estado (gravedad ascendente), no por cantidad. */
export function byCondition(list: GarmentSummary[]): Bucket[] {
  const rank = new Map(list.map((g) => [g.conditionId, g.conditionRank]));
  return group(list, (g) => g.conditionId, (g) => ({ label: conditionStars(g.conditionRank), note: g.conditionUsable ? undefined : 'no utilizable' })).sort(
    (a, b) => (rank.get(a.key as number) ?? 0) - (rank.get(b.key as number) ?? 0),
  );
}

/** Columnas por año de adquisición (años intermedios sin prendas incluidos, con 0) y total sin fecha. */
export function byYear(list: GarmentSummary[]): { columns: Bucket[]; undated: number } {
  const counts = new Map<number, number>();
  let undated = 0;
  for (const g of list) {
    const y = yearOf(g);
    if (y === null) undated++;
    else counts.set(y, (counts.get(y) ?? 0) + 1);
  }
  if (counts.size === 0) return { columns: [], undated };
  const years = [...counts.keys()];
  const [min, max] = [Math.min(...years), Math.max(...years)];
  const columns: Bucket[] = [];
  for (let y = min; y <= max; y++) columns.push({ key: y, label: String(y), count: counts.get(y) ?? 0 });
  return { columns, undated };
}

/** Deja las `n` primeras y agrupa el resto en «Otros» (solo si el resto tiene más de una). */
export function foldTail(buckets: Bucket[], n: number, label = 'Otros'): Bucket[] {
  if (buckets.length <= n + 1) return buckets;
  const rest = buckets.slice(n);
  return [...buckets.slice(0, n), { key: '__other', label: `${label} (${rest.length})`, count: rest.reduce((s, b) => s + b.count, 0) }];
}

export interface Kpis { total: number; usable: number; unusable: number; due: number; }

export function kpis(list: GarmentSummary[], now?: string): Kpis {
  const active = list.filter((g) => g.status === 'ACTIVE');
  return {
    total: list.length,
    usable: list.filter((g) => !badCondition(g, now)).length,
    unusable: list.filter((g) => badCondition(g, now)).length,
    due: active.filter((g) => needsReview(g, now)).length,
  };
}

export interface DetailRow { type: string; subtype: string; total: number; usable: number; unusable: number; }

/** Tabla por tipo y subtipo («—» si no tiene subtipo). */
export function detailRows(list: GarmentSummary[]): DetailRow[] {
  const map = new Map<string, DetailRow>();
  for (const g of list) {
    const subtype = g.subtypeName ?? '—';
    const key = `${g.typeName}\u0000${subtype}`;
    const r = map.get(key) ?? { type: g.typeName, subtype, total: 0, usable: 0, unusable: 0 };
    r.total++;
    if (!badCondition(g)) r.usable++;
    else r.unusable++;
    map.set(key, r);
  }
  return [...map.values()].sort((a, b) => a.type.localeCompare(b.type, 'es') || a.subtype.localeCompare(b.subtype, 'es'));
}

/** Porcentaje entero (0 si no hay total). */
export const percent = (n: number, total: number): number => (total ? Math.round((n * 100) / total) : 0);
