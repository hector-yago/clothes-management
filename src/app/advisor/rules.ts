import { Category, GarmentSummary } from '../api';
import { garmentTitle } from '../garment-utils';

/**
 * Asesor de combinaciones por reglas (sin IA): cada regla suma o resta puntos y deja su motivo en castellano.
 * Parte de BASE, suma pequeñas bonificaciones por armonía y resta por los problemas; el resultado va de 0 a 100.
 */
export const WEIGHTS = {
  base: 85,
  /** Estructura del conjunto */
  missingTop: -25,
  missingBottom: -25,
  missingFootwear: -15,
  duplicateBottom: -30,
  duplicateFootwear: -30,
  extraTop: -15, // a partir de la tercera parte superior
  duplicateOuterwear: -15,
  /** Color */
  allNeutral: 5,
  harmony: 4, // por cada pareja armónica (tope en `harmonyCap`)
  harmonyCap: 10,
  redGreen: -18,
  orangePink: -12,
  loudPair: -8,
  tooManyHues: -15,
  twoPatterns: -20,
  /** Formalidad y temporada */
  formalityGap2: -15,
  formalityGap3: -30,
  noCommonSeason: -15,
  badCondition: -10,
  /** Umbrales del veredicto */
  match: 80,
  improvable: 55,
} as const;

export type Verdict = 'MATCH' | 'IMPROVABLE' | 'NO_MATCH';
export type ReasonKind = 'ok' | 'warn' | 'bad';
export interface Reason { kind: ReasonKind; text: string; delta: number; }
export interface Evaluation { score: number; verdict: Verdict; reasons: Reason[]; }
export interface Options {
  /** Temporadas «de todo el año»: una prenda con alguna de ellas (o sin temporadas) vale para cualquier época. */
  universalSeasonIds?: number[];
  /** Si es false se omiten las reglas de estructura (para comparar candidatos a completar un conjunto). */
  structure?: boolean;
}

export const CATEGORY_LABEL: Record<Category, string> = {
  TOP: 'Parte superior', BOTTOM: 'Parte inferior', FOOTWEAR: 'Calzado', UNDERWEAR: 'Ropa interior',
  OUTERWEAR: 'Abrigo', ACCESSORY: 'Complemento', OTHER: 'Otros',
};

export const VERDICT_LABEL: Record<Verdict, string> = { MATCH: 'Pega', IMPROVABLE: 'Mejorable', NO_MATCH: 'No pega' };

export function verdictOf(score: number): Verdict {
  return score >= WEIGHTS.match ? 'MATCH' : score >= WEIGHTS.improvable ? 'IMPROVABLE' : 'NO_MATCH';
}

// ---------- Color ----------
interface Hsl { h: number; s: number; l: number; }

export function hexToHsl(hex: string): Hsl {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

const hueDistance = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
const inRange = (h: number, from: number, to: number) => (from <= to ? h >= from && h <= to : h >= from || h <= to);

/** Color efectivo de una prenda (principal, o secundario si el principal es un patrón). Los neutros y patrones puros no cuentan como cromáticos. */
interface Chroma { name: string; hsl: Hsl; }

function chromaOf(g: GarmentSummary): Chroma | null {
  const pick = !g.primaryColorIsPattern
    ? { name: g.primaryColorName, hex: g.primaryColorHex, family: g.primaryColorFamily }
    : g.secondaryColorHex && !g.secondaryColorIsPattern
      ? { name: g.secondaryColorName ?? '', hex: g.secondaryColorHex, family: g.secondaryColorFamily }
      : null;
  if (!pick) return null;
  const hsl = hexToHsl(pick.hex);
  const neutral = pick.family === 'NEUTRAL' || hsl.s < 0.18 || hsl.l < 0.12 || hsl.l > 0.92;
  return neutral ? null : { name: pick.name, hsl };
}

const isPattern = (g: GarmentSummary) => g.primaryColorIsPattern || g.secondaryColorIsPattern === true;
const short = (g: GarmentSummary) => g.typeName.toLowerCase();

/** Reglas de color entre dos prendas con color cromático. */
function pairReason(a: GarmentSummary, ca: Chroma, b: GarmentSummary, cb: Chroma): Reason | null {
  const [x, y] = [ca.hsl, cb.hsl];
  const who = `${ca.name} (${short(a)}) y ${cb.name} (${short(b)})`;
  const red = (h: number) => inRange(h, 340, 15);
  const green = (h: number) => inRange(h, 75, 165);
  const orange = (h: number) => inRange(h, 16, 45);
  const pink = (h: number) => inRange(h, 290, 345);
  if ((red(x.h) && green(y.h)) || (green(x.h) && red(y.h))) return { kind: 'bad', text: `${who} chocan (rojo con verde).`, delta: WEIGHTS.redGreen };
  if ((orange(x.h) && pink(y.h)) || (pink(x.h) && orange(y.h))) return { kind: 'bad', text: `${who} chocan (naranja con rosa).`, delta: WEIGHTS.orangePink };
  const d = hueDistance(x.h, y.h);
  if (d <= 20) return { kind: 'ok', text: `${who}: tonos similares, conjunto monocromático.`, delta: WEIGHTS.harmony };
  if (d <= 60) return { kind: 'ok', text: `${who}: colores análogos, combinan bien.`, delta: WEIGHTS.harmony };
  if (d >= 150) return { kind: 'ok', text: `${who}: colores complementarios.`, delta: WEIGHTS.harmony };
  if (x.s > 0.55 && y.s > 0.55) return { kind: 'warn', text: `${who}: dos colores intensos sin relación entre sí.`, delta: WEIGHTS.loudPair };
  return null;
}

function colorReasons(outfit: GarmentSummary[]): Reason[] {
  const reasons: Reason[] = [];
  const chromas = outfit.map((g) => ({ g, c: chromaOf(g) })).filter((x): x is { g: GarmentSummary; c: Chroma } => x.c !== null);

  const patterns = outfit.filter(isPattern);
  if (patterns.length >= 2) {
    reasons.push({ kind: 'bad', text: `Dos estampados o rayas compiten (${patterns.map((g) => garmentTitle(g).toLowerCase()).join(' y ')}).`, delta: WEIGHTS.twoPatterns });
  }

  if (chromas.length === 0) {
    if (outfit.length >= 2 && patterns.length < 2) reasons.push({ kind: 'ok', text: 'Base neutra: combina con todo.', delta: WEIGHTS.allNeutral });
    return reasons;
  }

  let harmony = 0;
  const pairs: Reason[] = [];
  for (let i = 0; i < chromas.length; i++) {
    for (let j = i + 1; j < chromas.length; j++) {
      const r = pairReason(chromas[i].g, chromas[i].c, chromas[j].g, chromas[j].c);
      if (!r) continue;
      if (r.delta > 0) {
        harmony += r.delta;
        if (harmony > WEIGHTS.harmonyCap) r.delta = Math.max(0, r.delta - (harmony - WEIGHTS.harmonyCap));
      }
      pairs.push(r);
    }
  }
  reasons.push(...pairs);

  const hueGroups = new Set(chromas.map((x) => Math.floor(x.c.hsl.h / 45)));
  if (hueGroups.size > 3) {
    reasons.push({ kind: 'warn', text: `Demasiados colores distintos (${hueGroups.size}): conviene limitarse a tres como máximo.`, delta: WEIGHTS.tooManyHues });
  } else if (chromas.length === 1 && outfit.length >= 2) {
    reasons.push({ kind: 'ok', text: `Un solo color con presencia (${chromas[0].c.name}) sobre una base neutra.`, delta: WEIGHTS.allNeutral });
  }
  return reasons;
}

// ---------- Estructura, formalidad y temporada ----------
function structureReasons(outfit: GarmentSummary[]): Reason[] {
  const reasons: Reason[] = [];
  const count = (cat: Category) => outfit.filter((g) => g.typeCategory === cat).length;
  const [tops, bottoms, shoes, coats] = [count('TOP'), count('BOTTOM'), count('FOOTWEAR'), count('OUTERWEAR')];
  if (tops === 0) reasons.push({ kind: 'bad', text: 'Falta una parte superior.', delta: WEIGHTS.missingTop });
  if (bottoms === 0) reasons.push({ kind: 'bad', text: 'Falta una parte inferior.', delta: WEIGHTS.missingBottom });
  if (shoes === 0) reasons.push({ kind: 'warn', text: 'Falta el calzado.', delta: WEIGHTS.missingFootwear });
  if (bottoms > 1) reasons.push({ kind: 'bad', text: 'Hay dos prendas de parte inferior.', delta: WEIGHTS.duplicateBottom });
  if (shoes > 1) reasons.push({ kind: 'bad', text: 'Hay dos pares de calzado.', delta: WEIGHTS.duplicateFootwear });
  if (tops > 2) reasons.push({ kind: 'warn', text: 'Tres o más partes superiores: demasiadas capas.', delta: WEIGHTS.extraTop });
  if (coats > 1) reasons.push({ kind: 'warn', text: 'Dos abrigos a la vez.', delta: WEIGHTS.duplicateOuterwear });
  if (reasons.length === 0 && tops && bottoms && shoes) reasons.push({ kind: 'ok', text: 'Conjunto completo: parte superior, inferior y calzado.', delta: 0 });
  return reasons;
}

function formalityReasons(outfit: GarmentSummary[]): Reason[] {
  const known = outfit.filter((g) => g.formalityRank !== null);
  if (known.length < 2) return [];
  const ranks = known.map((g) => g.formalityRank as number);
  const [lo, hi] = [Math.min(...ranks), Math.max(...ranks)];
  const low = known.find((g) => g.formalityRank === lo)!;
  const high = known.find((g) => g.formalityRank === hi)!;
  const gap = hi - lo;
  if (gap >= 3) return [{ kind: 'bad', text: `Formalidad muy dispar: ${garmentTitle(high)} (${high.formalityName}) con ${garmentTitle(low)} (${low.formalityName}).`, delta: WEIGHTS.formalityGap3 }];
  if (gap === 2) return [{ kind: 'warn', text: `Formalidad algo dispar: ${garmentTitle(high)} (${high.formalityName}) con ${garmentTitle(low)} (${low.formalityName}).`, delta: WEIGHTS.formalityGap2 }];
  return [{ kind: 'ok', text: 'Formalidad homogénea.', delta: 0 }];
}

function seasonReasons(outfit: GarmentSummary[], universal: number[]): Reason[] {
  const seasonal = outfit.filter((g) => g.seasonIds.length > 0 && !g.seasonIds.some((s) => universal.includes(s)));
  if (seasonal.length < 2) return [];
  const common = seasonal.map((g) => g.seasonIds).reduce((acc, s) => acc.filter((x) => s.includes(x)));
  if (common.length === 0) return [{ kind: 'warn', text: 'No tienen ninguna temporada en común.', delta: WEIGHTS.noCommonSeason }];
  return [];
}

function conditionReasons(outfit: GarmentSummary[]): Reason[] {
  return outfit.filter((g) => !g.conditionUsable).map((g) => ({ kind: 'warn' as const, text: `${garmentTitle(g)} está en mal estado (${g.conditionName}).`, delta: WEIGHTS.badCondition }));
}

/** Evalúa un conjunto: puntuación 0–100, veredicto y los motivos que la explican. */
export function evaluate(outfit: GarmentSummary[], opts: Options = {}): Evaluation {
  const reasons = [
    ...(opts.structure === false ? [] : structureReasons(outfit)),
    ...colorReasons(outfit),
    ...formalityReasons(outfit),
    ...seasonReasons(outfit, opts.universalSeasonIds ?? []),
    ...conditionReasons(outfit),
  ];
  const score = Math.max(0, Math.min(100, WEIGHTS.base + reasons.reduce((s, r) => s + r.delta, 0)));
  // Primero lo que resta, luego lo neutro, al final lo que suma: lo importante arriba.
  const order = { bad: 0, warn: 1, ok: 2 } as const;
  reasons.sort((a, b) => order[a.kind] - order[b.kind]);
  return { score, verdict: verdictOf(score), reasons };
}

// ---------- Sugerencias ----------
export interface Suggestion { garment: GarmentSummary; evaluation: Evaluation; }
export interface SuggestionGroup { category: Category; items: Suggestion[]; }

/** Categorías que se pueden sugerir, por orden de importancia (la ropa interior no entra en conjuntos). */
export const SUGGESTED_CATEGORIES: Category[] = ['TOP', 'BOTTOM', 'FOOTWEAR', 'OUTERWEAR', 'ACCESSORY'];

/**
 * Para cada categoría que aún no tiene el conjunto, las `perCategory` prendas utilizables que mejor combinan con
 * lo ya elegido (sin contar las reglas de estructura, que serían iguales para todas).
 */
export function suggest(current: GarmentSummary[], pool: GarmentSummary[], opts: Options = {}, perCategory = 3): SuggestionGroup[] {
  if (current.length === 0) return [];
  const taken = new Set(current.map((g) => g.id));
  const has = new Set(current.map((g) => g.typeCategory));
  const groups: SuggestionGroup[] = [];
  for (const category of SUGGESTED_CATEGORIES) {
    if (has.has(category)) continue;
    const items = pool
      .filter((g) => g.typeCategory === category && g.status === 'ACTIVE' && g.conditionUsable && !taken.has(g.id))
      .map((garment) => ({ garment, evaluation: evaluate([...current, garment], { ...opts, structure: false }) }))
      .sort((a, b) => b.evaluation.score - a.evaluation.score || a.garment.id - b.garment.id)
      .slice(0, perCategory);
    if (items.length) groups.push({ category, items });
  }
  return groups;
}
