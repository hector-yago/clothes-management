import { TargetRow } from './api';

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

export const LIGHT_LABEL: Record<Light, string> = { ok: 'Al día', warn: 'Casi', bad: 'Faltan' };

/** Nombre de un subtipo precedido por el de su tipo («Pijama» + «Largo grueso» → «Pijama largo grueso»); si ya lo lleva, no se repite. */
export function subtypeLabel(typeName: string, subtypeName: string): string {
  if (subtypeName.toLowerCase().startsWith(typeName.toLowerCase())) return subtypeName;
  const rest = /^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]/.test(subtypeName) ? subtypeName[0].toLowerCase() + subtypeName.slice(1) : subtypeName;
  return `${typeName} ${rest}`;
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
