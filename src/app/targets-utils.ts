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
 * su color y subtipo si los tiene). Los huecos más concretos eligen primero; cada uno toma la mejor prenda libre.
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
    const i = free.findIndex((g) => (s.subtypeId === null || g.subtypeId === s.subtypeId) && (s.colorId === null || g.primaryColorId === s.colorId));
    if (i < 0) missing.push(s);
    else needed.add(free.splice(i, 1)[0].id);
  }
  return { needed, missing };
}
/** Ids de las prendas necesarias en los tipos que tienen objetivos (el resto no se evalúa). */
export function neededIds(rows: TargetRow[], garments: GarmentSummary[]): { types: Set<number>; needed: Set<number> } {
  const types = new Set(rows.filter((r) => r.desiredQty > 0).map((r) => r.typeId));
  const needed = new Set<number>();
  for (const t of types) {
    for (const id of planType(rows.filter((r) => r.typeId === t), garments.filter((g) => g.typeId === t)).needed) needed.add(id);
  }
  return { types, needed };
}

export interface BuyFilters { falta: boolean; sustituir: boolean; noReemplazable: boolean; }
export interface BuyItem { kind: 'falta' | 'sustituir'; typeId: number; typeName: string; subtypeId: number | null; subtypeName: string | null; colorName: string | null; }

/** Rango de estado a partir del cual una prenda tiene 2 estrellas o menos (6 − rango ≤ 2). */
const WEAK_RANK = 4;

/**
 * Lista de compra ajustada. «Falta»: huecos de objetivo sin prenda. «Sustituir»: prendas necesarias con 2 estrellas o menos.
 * «No reemplazable»: quita los que ya tienen un sustituto de más de 2 estrellas en el mismo subtipo (cualquier color;
 * si el hueco no tiene subtipo, cualquier prenda del tipo).
 */
export function buyList(rows: TargetRow[], garments: GarmentSummary[], f: BuyFilters): BuyItem[] {
  const out: BuyItem[] = [];
  const typeIds = [...new Set(rows.map((r) => r.typeId))];
  for (const typeId of typeIds) {
    const ofType = garments.filter((g) => g.typeId === typeId);
    const plan = planType(rows.filter((r) => r.typeId === typeId), ofType);
    const typeName = rows.find((r) => r.typeId === typeId)!.typeName;
    const subName = (id: number | null) => rows.find((r) => r.typeId === typeId && r.subtypeId === id)?.subtypeName ?? ofType.find((g) => g.subtypeId === id)?.subtypeName ?? null;
    const items: BuyItem[] = [];
    if (f.falta) for (const m of plan.missing) items.push({ kind: 'falta', typeId, typeName, subtypeId: m.subtypeId, subtypeName: m.subtypeName, colorName: m.colorName });
    if (f.sustituir) {
      for (const g of ofType) {
        if (g.status === 'ACTIVE' && plan.needed.has(g.id) && g.conditionRank >= WEAK_RANK) {
          items.push({ kind: 'sustituir', typeId, typeName, subtypeId: g.subtypeId, subtypeName: subName(g.subtypeId), colorName: g.primaryColorName });
        }
      }
    }
    const replaced = (i: BuyItem) => ofType.some((g) => g.status === 'ACTIVE' && g.conditionUsable && g.conditionRank < WEAK_RANK && (i.subtypeId === null || g.subtypeId === i.subtypeId));
    out.push(...(f.noReemplazable ? items.filter((i) => !replaced(i)) : items));
  }
  return out;
}

export function buyName(i: Pick<BuyItem, 'typeName' | 'subtypeName'>): string {
  return i.subtypeName ? `${i.typeName} · ${i.subtypeName}` : i.typeName;
}
