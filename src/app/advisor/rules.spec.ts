import { GarmentSummary } from '../api';
import { summary } from '../testing';
import { WEIGHTS, evaluate, hexToHsl, suggest, verdictOf } from './rules';

type Color = { name: string; hex: string; family: GarmentSummary['primaryColorFamily']; pattern?: boolean };
const C: Record<string, Color> = {
  negro: { name: 'Negro', hex: '#111111', family: 'NEUTRAL' },
  blanco: { name: 'Blanco', hex: '#ffffff', family: 'NEUTRAL' },
  vaquero: { name: 'Azul vaquero', hex: '#4a6a94', family: 'NEUTRAL' },
  azul: { name: 'Azul', hex: '#2f6fdd', family: 'COOL' },
  rojo: { name: 'Rojo', hex: '#d6453d', family: 'WARM' },
  verde: { name: 'Verde', hex: '#00a050', family: 'COOL' },
  naranja: { name: 'Naranja', hex: '#ee8a2b', family: 'WARM' },
  rosa: { name: 'Rosa', hex: '#f0408a', family: 'WARM' },
  amarillo: { name: 'Amarillo', hex: '#f2cf3a', family: 'WARM' },
  morado: { name: 'Morado', hex: '#7b4bb5', family: 'COOL' },
  azulClaro: { name: 'Azul claro', hex: '#3f7fe8', family: 'COOL' },
  rayas: { name: 'A rayas', hex: '#9aa1ae', family: null, pattern: true },
};

let nextId = 100;
function item(category: GarmentSummary['typeCategory'], color: keyof typeof C, over: Partial<GarmentSummary> = {}): GarmentSummary {
  const c = C[color];
  const names = { TOP: 'Camiseta', BOTTOM: 'Pantalón', FOOTWEAR: 'Zapatillas', OUTERWEAR: 'Chaqueta', ACCESSORY: 'Cinturón', UNDERWEAR: 'Calcetines', OTHER: 'Otro' };
  return summary({
    id: nextId++, typeName: names[category], subtypeName: null, typeCategory: category, primaryColorName: c.name,
    primaryColorHex: c.hex, primaryColorFamily: c.family, primaryColorIsPattern: !!c.pattern, ...over,
  });
}
const top = (c: keyof typeof C, o: Partial<GarmentSummary> = {}) => item('TOP', c, o);
const bottom = (c: keyof typeof C, o: Partial<GarmentSummary> = {}) => item('BOTTOM', c, o);
const shoes = (c: keyof typeof C, o: Partial<GarmentSummary> = {}) => item('FOOTWEAR', c, o);
const texts = (e: ReturnType<typeof evaluate>) => e.reasons.map((r) => r.text).join(' | ');

describe('asesor: color', () => {
  it('hexToHsl', () => {
    expect(hexToHsl('#111111').s).toBe(0);
    expect(hexToHsl('#ff0000').h).toBe(0);
    expect(hexToHsl('#00ff00').h).toBe(120);
    expect(hexToHsl('#0000ff').h).toBe(240);
    expect(hexToHsl('#ffffff').l).toBe(1);
  });

  it('conjunto neutro completo: pega y lo dice', () => {
    const e = evaluate([top('blanco'), bottom('vaquero'), shoes('negro')]);
    expect(e.score).toBe(WEIGHTS.base + WEIGHTS.allNeutral);
    expect(e.verdict).toBe('MATCH');
    expect(texts(e)).toContain('Base neutra');
    expect(texts(e)).toContain('Conjunto completo');
  });

  it('rojo con verde choca', () => {
    const e = evaluate([top('rojo'), bottom('verde'), shoes('negro')]);
    expect(e.score).toBe(WEIGHTS.base + WEIGHTS.redGreen);
    expect(e.verdict).toBe('IMPROVABLE');
    expect(e.reasons[0]).toMatchObject({ kind: 'bad' });
    expect(texts(e)).toContain('rojo con verde');
  });

  it('naranja con rosa choca', () => {
    const e = evaluate([top('naranja'), bottom('rosa'), shoes('blanco')]);
    expect(e.score).toBe(WEIGHTS.base + WEIGHTS.orangePink);
    expect(texts(e)).toContain('naranja con rosa');
  });

  it('complementarios (azul y naranja) y análogos suman', () => {
    const comp = evaluate([top('azul'), bottom('naranja'), shoes('negro')]);
    expect(comp.score).toBe(WEIGHTS.base + WEIGHTS.harmony);
    expect(texts(comp)).toContain('complementarios');
    const ana = evaluate([top('azul'), bottom('azulClaro'), shoes('negro')]);
    expect(ana.score).toBe(WEIGHTS.base + WEIGHTS.harmony);
    expect(texts(ana)).toMatch(/similares|análogos/);
  });

  it('dos colores intensos sin relación restan', () => {
    const e = evaluate([top('naranja'), bottom('verde'), shoes('negro')]);
    expect(e.score).toBe(WEIGHTS.base + WEIGHTS.loudPair);
    expect(e.reasons.find((r) => r.delta < 0)?.kind).toBe('warn');
  });

  it('un solo color con presencia sobre base neutra suma', () => {
    const e = evaluate([top('azul'), bottom('vaquero'), shoes('blanco')]);
    expect(e.score).toBe(WEIGHTS.base + WEIGHTS.allNeutral);
    expect(texts(e)).toContain('Un solo color con presencia (Azul)');
  });

  it('la armonía tiene tope', () => {
    const e = evaluate([top('azul'), bottom('azulClaro'), item('OUTERWEAR', 'azul'), shoes('azulClaro'), item('ACCESSORY', 'azul')]);
    const gained = e.reasons.filter((r) => r.delta > 0).reduce((s, r) => s + r.delta, 0);
    expect(gained).toBe(WEIGHTS.harmonyCap);
  });

  it('demasiados colores distintos', () => {
    const e = evaluate([top('rojo'), bottom('amarillo'), shoes('azul'), item('OUTERWEAR', 'morado')]);
    expect(texts(e)).toContain('Demasiados colores distintos');
  });

  it('dos estampados compiten; uno solo no pasa nada', () => {
    const two = evaluate([top('rayas'), bottom('rayas'), shoes('negro')]);
    expect(two.score).toBe(WEIGHTS.base + WEIGHTS.twoPatterns);
    expect(texts(two)).toContain('Dos estampados o rayas');
    const one = evaluate([top('rayas'), bottom('vaquero'), shoes('negro')]);
    expect(one.score).toBe(WEIGHTS.base + WEIGHTS.allNeutral);
  });

  it('un patrón con color secundario real usa ese color', () => {
    const striped = top('rayas', { secondaryColorName: 'Rojo', secondaryColorHex: '#d6453d', secondaryColorFamily: 'WARM', secondaryColorIsPattern: false });
    expect(texts(evaluate([striped, bottom('verde'), shoes('negro')]))).toContain('rojo con verde');
  });
});

describe('asesor: estructura', () => {
  it('faltan piezas', () => {
    expect(evaluate([top('blanco'), bottom('negro')]).score).toBe(WEIGHTS.base + WEIGHTS.allNeutral + WEIGHTS.missingFootwear);
    expect(evaluate([top('blanco')]).score).toBe(WEIGHTS.base + WEIGHTS.missingBottom + WEIGHTS.missingFootwear);
    const none = evaluate([shoes('negro')]);
    expect(none.verdict).toBe('NO_MATCH');
    expect(texts(none)).toContain('Falta una parte superior');
  });

  it('duplicados', () => {
    expect(texts(evaluate([top('blanco'), bottom('negro'), bottom('vaquero'), shoes('negro')]))).toContain('dos prendas de parte inferior');
    expect(texts(evaluate([top('blanco'), bottom('negro'), shoes('negro'), shoes('blanco')]))).toContain('dos pares de calzado');
    expect(texts(evaluate([top('blanco'), top('negro'), top('blanco'), bottom('negro'), shoes('negro')]))).toContain('Tres o más partes superiores');
    expect(texts(evaluate([top('blanco'), bottom('negro'), shoes('negro'), item('OUTERWEAR', 'negro'), item('OUTERWEAR', 'blanco')]))).toContain('Dos abrigos');
  });

  it('sin reglas de estructura (para comparar candidatos)', () => {
    const e = evaluate([top('blanco')], { structure: false });
    expect(e.reasons.some((r) => /Falta/.test(r.text))).toBe(false);
  });
});

describe('asesor: formalidad, temporada y estado', () => {
  const f = (rank: number, name: string) => ({ formalityRank: rank, formalityName: name });

  it('formalidad dispar de 3 y de 2 niveles, y homogénea', () => {
    const w3 = evaluate([top('blanco', f(4, 'Formal')), bottom('negro', f(4, 'Formal')), shoes('negro', f(1, 'Deportiva'))]);
    expect(w3.score).toBe(WEIGHTS.base + WEIGHTS.allNeutral + WEIGHTS.formalityGap3);
    expect(texts(w3)).toContain('muy dispar');
    const w2 = evaluate([top('blanco', f(3, 'Smart casual')), bottom('negro', f(1, 'Deportiva')), shoes('negro')]);
    expect(w2.score).toBe(WEIGHTS.base + WEIGHTS.allNeutral + WEIGHTS.formalityGap2);
    const same = evaluate([top('blanco', f(2, 'Casual')), bottom('negro', f(3, 'Smart casual')), shoes('negro')]);
    expect(texts(same)).toContain('Formalidad homogénea');
  });

  it('las prendas sin formalidad no cuentan', () => {
    expect(texts(evaluate([top('blanco', f(4, 'Formal')), bottom('negro'), shoes('negro')]))).not.toContain('Formalidad');
  });

  it('temporadas sin nada en común restan; las de todo el año o sin temporada no', () => {
    const verano = top('blanco', { seasonIds: [1] });
    const invierno = bottom('negro', { seasonIds: [2] });
    expect(evaluate([verano, invierno, shoes('negro')]).reasons.some((r) => /temporada en común/.test(r.text))).toBe(true);
    expect(evaluate([verano, bottom('negro', { seasonIds: [2, 9] }), shoes('negro')], { universalSeasonIds: [9] }).reasons.some((r) => /temporada/.test(r.text))).toBe(false);
    expect(evaluate([verano, bottom('negro'), shoes('negro')]).reasons.some((r) => /temporada/.test(r.text))).toBe(false);
    expect(evaluate([verano, bottom('negro', { seasonIds: [1, 2] }), shoes('negro')]).reasons.some((r) => /temporada/.test(r.text))).toBe(false);
  });

  it('prenda en mal estado resta por cada una', () => {
    const bad = { conditionUsable: false, conditionName: 'Malo' };
    const e = evaluate([top('blanco', bad), bottom('negro', bad), shoes('negro')]);
    expect(e.score).toBe(WEIGHTS.base + WEIGHTS.allNeutral + 2 * WEIGHTS.badCondition);
    expect(texts(e)).toContain('en mal estado (Malo)');
  });

  it('la puntuación nunca baja de 0 y los motivos se ordenan de peor a mejor', () => {
    const e = evaluate([bottom('rayas'), bottom('rayas'), shoes('rojo'), shoes('verde'), item('OUTERWEAR', 'rayas', { conditionUsable: false }), item('OUTERWEAR', 'negro')]);
    expect(e.score).toBe(0);
    const kinds = e.reasons.map((r) => r.kind);
    expect(kinds).toEqual([...kinds].sort((a, b) => ({ bad: 0, warn: 1, ok: 2 })[a] - ({ bad: 0, warn: 1, ok: 2 })[b]));
  });

  it('veredictos en los límites', () => {
    expect([verdictOf(80), verdictOf(79), verdictOf(55), verdictOf(54), verdictOf(100), verdictOf(0)]).toEqual(
      ['MATCH', 'IMPROVABLE', 'IMPROVABLE', 'NO_MATCH', 'MATCH', 'NO_MATCH'],
    );
  });
});

describe('asesor: sugerencias', () => {
  const current = [top('azul', { id: 1 })];

  it('sin prendas elegidas no sugiere nada', () => {
    expect(suggest([], [bottom('negro')])).toEqual([]);
  });

  it('sugiere por categoría ausente, mejores primero, y descarta bajas, malas y ya elegidas', () => {
    const pool = [
      ...current,
      top('negro'), // misma categoría que la ya elegida: no se sugiere
      bottom('rojo', { id: 10 }), // intenso sin relación con el azul
      bottom('naranja', { id: 11 }), // complementario
      bottom('vaquero', { id: 12 }), // neutro
      bottom('negro', { id: 13, status: 'DISCARDED' }),
      bottom('blanco', { id: 14, conditionUsable: false }),
      shoes('blanco', { id: 20 }),
      item('UNDERWEAR', 'blanco', { id: 30 }),
    ];
    const groups = suggest(current, pool);
    expect(groups.map((g) => g.category)).toEqual(['BOTTOM', 'FOOTWEAR']);
    const ids = groups[0].items.map((s) => s.garment.id);
    expect(ids).toEqual([12, 11, 10]);
    expect(groups[0].items[0].evaluation.score).toBeGreaterThan(groups[0].items[2].evaluation.score);
    expect(groups[0].items.some((s) => [13, 14].includes(s.garment.id))).toBe(false);
  });

  it('limita a N por categoría y desempata por id', () => {
    const pool = [10, 11, 12, 13, 14].map((id) => bottom('negro', { id }));
    const g = suggest(current, pool, {}, 2);
    expect(g[0].items.map((s) => s.garment.id)).toEqual([10, 11]);
  });

  it('tiene en cuenta todas las prendas ya elegidas (colores y formalidad)', () => {
    const base = [top('rojo', { id: 1 }), shoes('negro', { id: 2 })];
    const g = suggest(base, [bottom('verde', { id: 10 }), bottom('vaquero', { id: 11 })]);
    expect(g[0].items.map((s) => s.garment.id)).toEqual([11, 10]);
    expect(texts(g[0].items[1].evaluation)).toContain('rojo con verde');
  });
});
