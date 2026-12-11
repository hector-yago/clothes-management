import { actionTag, addMonths, colorLabel, garmentTitle, badCondition, needsReview, pastLifespan, today, conditionStars, conditionStarsLabel } from './garment-utils';

describe('garment-utils', () => {
  it('addMonths ajusta fin de mes y cruza años', () => {
    expect(addMonths('2026-08-31', -6)).toBe('2026-02-28');
    expect(addMonths('2026-01-15', -6)).toBe('2025-07-15');
    expect(addMonths('2026-11-10', 3)).toBe('2027-02-10');
  });

  it('today devuelve AAAA-MM-DD', () => {
    expect(today()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  describe('needsReview', () => {
    const g = (o: object) => ({ status: 'ACTIVE' as const, lastReviewOn: null, acquiredOn: null, createdAt: '2026-11-01 10:00:00', ...o });
    const now = '2026-11-10';

    it('usa la última revisión, si no la adquisición y si no el alta', () => {
      expect(needsReview(g({ lastReviewOn: '2026-01-01', acquiredOn: '2026-10-01' }), now)).toBe(true);
      expect(needsReview(g({ lastReviewOn: '2026-09-01', acquiredOn: '2020-01-01' }), now)).toBe(false);
      expect(needsReview(g({ acquiredOn: '2025-01-01' }), now)).toBe(true);
      expect(needsReview(g({}), now)).toBe(false);
      expect(needsReview(g({ createdAt: '2025-01-01 00:00:00' }), now)).toBe(true);
    });

    it('el límite exacto de 6 meses aún no cuenta', () => {
      expect(needsReview(g({ lastReviewOn: '2026-05-10' }), now)).toBe(false);
      expect(needsReview(g({ lastReviewOn: '2026-05-09' }), now)).toBe(true);
    });

    it('las prendas de baja no se revisan', () => {
      expect(needsReview(g({ status: 'DISCARDED', lastReviewOn: '2000-01-01' }), now)).toBe(false);
    });
  });

  it('títulos y colores', () => {
    expect(garmentTitle({ typeName: 'Camiseta', subtypeName: 'Polo' })).toBe('Camiseta · Polo');
    expect(garmentTitle({ typeName: 'Camiseta', subtypeName: null })).toBe('Camiseta');
    expect(colorLabel({ primaryColorName: 'Azul', secondaryColorName: 'Blanco' })).toBe('Azul / Blanco');
    expect(colorLabel({ primaryColorName: 'Azul', secondaryColorName: null })).toBe('Azul');
  });

  it('estado en estrellas: rango 1 = 5 estrellas, rango 5 = 1 estrella', () => {
    expect(conditionStars(1)).toBe('★★★★★');
    expect(conditionStars(3)).toBe('★★★☆☆');
    expect(conditionStars(5)).toBe('★☆☆☆☆');
    expect(conditionStarsLabel(1)).toBe('5 de 5 estrellas');
  });

  it('badCondition: 1 o 2 estrellas, o fin de vida', () => {
    const g = (acquiredOn: string | null, stars: number) => ({ status: 'ACTIVE' as const, acquiredOn, typeName: 'Camiseta', typeCategory: 'TOP' as never, subtypeName: null, conditionRank: 6 - stars });
    expect(badCondition(g('2026-01-01', 1), '2026-12-11')).toBe(true);
    expect(badCondition(g('2026-01-01', 2), '2026-12-11')).toBe(true);
    expect(badCondition(g('2026-01-01', 3), '2026-12-11')).toBe(false);
    expect(badCondition(g('2000-01-01', 3), '2026-12-11')).toBe(true);
    expect(badCondition(g('2000-01-01', 5), '2026-12-11')).toBe(false);
  });

  it('pastLifespan: compara la antigüedad con la vida útil del tipo, con el subtipo por delante', () => {
    const g = (acquiredOn: string | null, typeName: string, typeCategory: string, subtypeName: string | null = null, stars = 3) =>
      ({ status: 'ACTIVE' as const, acquiredOn, typeName, typeCategory: typeCategory as never, subtypeName, conditionRank: 6 - stars });
    expect(pastLifespan(g('2022-12-10', 'Camiseta', 'TOP'), '2026-12-11')).toBe(true);
    expect(pastLifespan(g('2022-12-11', 'Camiseta', 'TOP'), '2026-12-11')).toBe(false);
    expect(pastLifespan(g('2023-06-01', 'Camiseta', 'TOP', 'Tirantes / interior'), '2026-12-11')).toBe(true);
    expect(pastLifespan(g('2015-01-01', 'Cazadora', 'OUTERWEAR', 'Vaquera'), '2026-12-11')).toBe(false);
    expect(pastLifespan(g('2019-01-01', 'Pantalón corto', 'SPORT'), '2026-12-11')).toBe(true);
    expect(pastLifespan(g('2019-01-01', 'Pantalón corto', 'BOTTOM'), '2026-12-11')).toBe(true);
    expect(pastLifespan(g('2021-01-01', 'Pantalón corto', 'BOTTOM'), '2026-12-11')).toBe(false);
    expect(pastLifespan(g('2000-01-01', 'Camiseta', 'TOP', null, 5), '2026-12-11')).toBe(false);
    expect(pastLifespan(g('2000-01-01', 'Camiseta', 'TOP', null, 4), '2026-12-11')).toBe(true);
    expect(pastLifespan(g(null, 'Camiseta', 'TOP'), '2026-12-11')).toBe(false);
    expect(pastLifespan(g('2000-01-01', 'Inventado', 'TOP'), '2026-12-11')).toBe(false);
    expect(pastLifespan({ ...g('2000-01-01', 'Camiseta', 'TOP'), status: 'DISCARDED' as never }, '2026-12-11')).toBe(false);
  });

  it('actionTag: Tirar, Donar y Sustituir según estrellas, categoría y necesidad', () => {
    const g = (stars: number, typeCategory = 'TOP') => ({ status: 'ACTIVE' as const, conditionRank: 6 - stars, typeCategory: typeCategory as never });
    expect(actionTag(g(1), true)).toBe('Tirar');
    expect(actionTag(g(2, 'UNDERWEAR'), true)).toBe('Tirar');
    expect(actionTag(g(3, 'UNDERWEAR'), false)).toBeNull();
    expect(actionTag(g(2), false)).toBe('Donar');
    expect(actionTag(g(2), true)).toBe('Sustituir');
    expect(actionTag(g(2), null)).toBeNull();
    expect(actionTag(g(4), false)).toBeNull();
    expect(actionTag({ ...g(1), status: 'DISCARDED' as never }, false)).toBeNull();
  });
});
