import { GarmentSummary, TargetRow } from './api';

export type Light = 'ok' | 'warn' | 'bad';

/** Umbral a partir del cual «casi» tienes las prendas objetivo (tengo / objetivo). */
export const WARN_RATIO = 0.75;

/** Semáforo: al día (tengo ≥ objetivo), casi (≥ 75 %) o faltan (< 75 %). */
export function light(have: number, desired: number): Light {
  if (have >= desired) return 'ok';
  return have / desired >= WARN_RATIO ? 'warn' : 'bad';
}

/** Color del «tengo» frente al «quiero»: rojo si falta, verde si sobra, neutro si coincide. */
export function haveTone(have: number, desired: number): 'bad' | 'ok' | '' {
  if (have < desired) return 'bad';
  return have > desired ? 'ok' : '';
}


export function targetName(r: Pick<TargetRow, 'typeName' | 'subtypeName'>): string {
  return r.subtypeName ? `${r.typeName} · ${r.subtypeName}` : r.typeName;
}

/** Filas con algo que comprar, en el orden recibido. */
export function toBuy(rows: TargetRow[]): TargetRow[] {
  return rows.filter((r) => r.missing > 0);
}

/** Lista de compra en texto plano, lista para pegar en un mensaje o nota. */
export function shoppingText(rows: TargetRow[]): string {
  return toBuy(rows).map((r) => `- ${targetName(r)}: ${r.missing}`).join('\n');
}


/** Prenda deseada que aún no se tiene: se muestra como hueco a comprar, con lo que ya se sabe de ella. */
export interface MissingSlot { subtypeId: number | null; subtypeName: string | null; colorId: number | null; colorName: string | null; colorHex: string | null; }
export interface TypePlan { needed: Set<number>; missing: MissingSlot[]; }

/** Primero las de más estrellas (menor rango) y, a igualdad, la más reciente. */
function byValue(a: GarmentSummary, b: GarmentSummary): number {
  const date = (g: GarmentSummary) => g.acquiredOn ?? g.createdAt.slice(0, 10);
  return a.conditionRank - b.conditionRank || date(b).localeCompare(date(a)) || b.id - a.id;
}

/**
 * Reparte las prendas utilizables de un tipo entre los huecos de sus objetivos (uno por prenda deseada, con
 * su color y subtipo si los tiene). Los huecos más concretos eligen primero; cada uno toma la mejor prenda libre
 * (una prenda sin subtipo vale para cualquier subtipo; solo se descartan las de otro subtipo).
 * Las prendas que quedan sin hueco no son necesarias; los huecos sin prenda son lo que falta.
 */
export function planType(rows: TargetRow[], garments: GarmentSummary[]): TypePlan {
  const free = garments.filter((g) => g.status === 'ACTIVE' && g.conditionUsable).sort(byValue);
  const slots = rows.flatMap((r) =>
    Array.from({ length: r.desiredQty }, (_, i): MissingSlot => {
      const c = r.colors[i] ?? null;
      return { subtypeId: r.subtypeId, subtypeName: r.subtypeName, colorId: c?.colorId ?? null, colorName: c?.name ?? null, colorHex: c?.hex ?? null };
    }),
  );
  const rank = (s: MissingSlot) => (s.subtypeId !== null ? 0 : 2) + (s.colorId !== null ? 0 : 1);
  slots.sort((a, b) => rank(a) - rank(b));
  const needed = new Set<number>();
  const missing: MissingSlot[] = [];
  for (const s of slots) {
    const i = free.findIndex((g) => (s.subtypeId === null || g.subtypeId === null || g.subtypeId === s.subtypeId) && (s.colorId === null || g.primaryColorId === s.colorId));
    if (i < 0) missing.push(s);
    else needed.add(free.splice(i, 1)[0].id);
  }
  return { needed, missing };
}