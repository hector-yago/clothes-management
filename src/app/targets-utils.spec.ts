import { TargetRow } from './api';
import { summary } from './testing';
import { buyList, haveTone, light, planType, shoppingText, targetName, toBuy } from './targets-utils';

const row = (o: Partial<TargetRow>): TargetRow => ({
  id: 1, typeId: 1, typeName: 'Camiseta', subtypeId: null, subtypeName: null, desiredQty: 10, have: 8, unusable: 0, missing: 2, colors: [], ...o,
});

describe('targets-utils', () => {
  it('semáforo: al día, casi (≥ 75 %) y faltan', () => {
    expect(light(10, 10)).toBe('ok');
    expect(light(12, 10)).toBe('ok');
    expect(light(0, 0)).toBe('ok');
    expect(light(8, 10)).toBe('warn');
    expect(light(3, 4)).toBe('warn'); // justo 75 %
    expect(light(10, 14)).toBe('bad'); // 71 %
    expect(light(0, 3)).toBe('bad');
  });

  it('color del tengo: rojo si falta, verde si sobra, neutro si coincide', () => {
    expect(haveTone(2, 5)).toBe('bad');
    expect(haveTone(7, 5)).toBe('ok');
    expect(haveTone(5, 5)).toBe('');
  });

  it('nombre y lista de compra solo con lo que falta', () => {
    const rows = [
      row({}),
      row({ id: 2, typeName: 'Calcetines', subtypeName: 'Tobilleros', desiredQty: 6, have: 2, missing: 4 }),
      row({ id: 3, typeName: 'Vaquero', desiredQty: 1, have: 1, missing: 0 }),
    ];
    expect(targetName(rows[1])).toBe('Calcetines · Tobilleros');
    expect(targetName(rows[0])).toBe('Camiseta');
    expect(toBuy(rows).map((r) => r.id)).toEqual([1, 2]);
    expect(shoppingText(rows)).toBe('- Camiseta: 2\n- Calcetines · Tobilleros: 4');
    expect(shoppingText([rows[2]])).toBe('');
  });

  it('buyList: falta, sustituir y no reemplazable combinables', () => {
    const rows = [row({ desiredQty: 3, subtypeId: 10, subtypeName: 'Polo' })];
    const g = (id: number, rank: number, color: number, sub = 10) => summary({ id, typeId: 1, subtypeId: sub, primaryColorId: color, conditionRank: rank, acquiredOn: '2026-01-01' });
    const none = { falta: false, sustituir: false, noReemplazable: false };
    // 3 huecos: una prenda de 5★ (rango 1), una de 2★ (rango 4) y una de 1★ (rango 5)
    const garments = [g(1, 1, 1), g(2, 4, 1), g(3, 5, 1)];
    const falta = buyList(rows, garments, { ...none, falta: true });
    expect(falta).toEqual([]); // los tres huecos están ocupados
    const sust = buyList(rows, garments, { ...none, sustituir: true });
    expect(sust.map((i) => i.kind)).toEqual(['sustituir', 'sustituir']); // 2★ y 1★ ocupan hueco
    // hay un sustituto de más de 2★ en el mismo subtipo: «no reemplazable» las quita
    expect(buyList(rows, garments, { ...none, sustituir: true, noReemplazable: true })).toEqual([]);
    // un subtipo sin sustituto sigue en la lista
    const solo = [g(2, 4, 1), g(3, 5, 1)];
    expect(buyList(rows, solo, { falta: true, sustituir: true, noReemplazable: true }).map((i) => i.kind)).toEqual(['falta', 'sustituir', 'sustituir']);
    expect(buyList(rows, solo, none)).toEqual([]);
  });

  it('planType: 3 negros y 1 azul con objetivo negro, azul y verde', () => {
    const g = (id: number, color: number, rank: number, created: string) =>
      summary({ id, primaryColorId: color, conditionRank: rank, acquiredOn: created, subtypeId: null });
    const garments = [g(1, 1, 2, '2026-01-01'), g(2, 1, 1, '2026-02-01'), g(3, 1, 1, '2026-03-01'), g(4, 2, 2, '2026-01-01')];
    const colors = [1, 2, 3].map((colorId) => ({ colorId, name: `c${colorId}`, hex: '#000', covered: false }));
    const plan = planType([row({ desiredQty: 3, colors })], garments);
    expect([...plan.needed].sort()).toEqual([3, 4]); // el negro con más estrellas y más reciente, y el azul
    expect(plan.missing.map((m) => m.colorId)).toEqual([3]);
  });

  it('planType: con sobrantes y sin color, es necesaria la de más estrellas y luego la adquirida más recientemente', () => {
    const polo = (id: number, color: number, rank: number, on: string) => summary({ id, primaryColorId: color, conditionRank: rank, acquiredOn: on, subtypeId: null });
    expect([...planType([row({ desiredQty: 1 })], [polo(1, 1, 3, '2026-05-01'), polo(2, 2, 1, '2025-01-01')]).needed]).toEqual([2]);
    expect([...planType([row({ desiredQty: 1 })], [polo(1, 1, 2, '2025-01-01'), polo(2, 2, 2, '2026-05-01')]).needed]).toEqual([2]);
    // con un color pedido que no existe en el armario, el hueco sigue faltando
    const colors = [{ colorId: 9, name: 'verde', hex: '#0f0', covered: false }];
    expect(planType([row({ desiredQty: 1, colors })], [polo(1, 1, 1, '2026-05-01')]).missing.length).toBe(1);
  });

  it('planType: sin color, las mejores prendas ocupan los huecos y las no utilizables no cuentan', () => {
    const garments = [summary({ id: 1, conditionRank: 3 }), summary({ id: 2, conditionRank: 1 }), summary({ id: 3, conditionUsable: false, conditionRank: 1 })];
    const plan = planType([row({ desiredQty: 2 })], garments);
    expect([...plan.needed].sort()).toEqual([1, 2]);
    expect(plan.missing).toEqual([]);
  });
});