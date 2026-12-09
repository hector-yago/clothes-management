import { summary } from './testing';
import { applyFilter, byColor, byCondition, byType, byYear, detailRows, emptyFilter, foldTail, isFiltered, kpis, percent, yearOf } from './stats-utils';

const g = summary;
const data = [
  g({ id: 1, typeId: 1, typeName: 'Camiseta', subtypeId: 10, subtypeName: 'Polo', primaryColorId: 20, primaryColorName: 'Azul', acquiredOn: '2024-03-01', seasonIds: [60] }),
  g({ id: 2, typeId: 1, typeName: 'Camiseta', subtypeId: null, subtypeName: null, primaryColorId: 21, primaryColorName: 'Blanco', secondaryColorId: 20, acquiredOn: '2026-01-10', conditionId: 41, conditionName: 'Malo', conditionUsable: false, conditionRank: 5 }),
  g({ id: 3, typeId: 2, typeName: 'Zapatos', subtypeId: 11, subtypeName: 'Bota', primaryColorId: 20, sizeId: 32, acquiredOn: null, lastReviewOn: '2026-11-01' }),
  g({ id: 4, typeId: 1, typeName: 'Camiseta', subtypeId: 10, subtypeName: 'Polo', status: 'DISCARDED', discardedOn: '2026-10-01', acquiredOn: '2024-12-31' }),
];
const ids = (l: { id: number }[]) => l.map((x) => x.id);

describe('stats-utils', () => {
  it('filtro por defecto: solo activas; isFiltered detecta cambios', () => {
    expect(ids(applyFilter(data, emptyFilter()))).toEqual([1, 2, 3]);
    expect(isFiltered(emptyFilter())).toBe(false);
    expect(isFiltered({ ...emptyFilter(), typeId: 1 })).toBe(true);
    expect(isFiltered({ ...emptyFilter(), status: 'ALL' })).toBe(true);
  });

  it('cada filtro por separado y combinados', () => {
    const f = emptyFilter();
    expect(ids(applyFilter(data, { ...f, status: 'ALL' }))).toEqual([1, 2, 3, 4]);
    expect(ids(applyFilter(data, { ...f, status: 'DISCARDED' }))).toEqual([4]);
    expect(ids(applyFilter(data, { ...f, typeId: 1 }))).toEqual([1, 2]);
    expect(ids(applyFilter(data, { ...f, typeId: 1, subtypeId: 10 }))).toEqual([1]);
    expect(ids(applyFilter(data, { ...f, colorId: 20 }))).toEqual([1, 2, 3]); // principal o secundario
    expect(ids(applyFilter(data, { ...f, colorId: 21 }))).toEqual([2]);
    expect(ids(applyFilter(data, { ...f, conditionId: 41 }))).toEqual([2]);
    expect(ids(applyFilter(data, { ...f, sizeId: 32 }))).toEqual([3]);
    expect(ids(applyFilter(data, { ...f, seasonId: 60 }))).toEqual([1]);
    expect(ids(applyFilter(data, { ...f, year: 2026 }))).toEqual([2]);
    expect(ids(applyFilter(data, { ...f, year: 'none' }))).toEqual([3]);
    expect(ids(applyFilter(data, { ...f, typeId: 1, year: 2024, colorId: 20 }))).toEqual([1]);
  });

  it('yearOf', () => {
    expect(yearOf({ acquiredOn: '2025-06-01' })).toBe(2025);
    expect(yearOf({ acquiredOn: null })).toBeNull();
  });

  it('por tipo y por color: ordenados por cantidad y luego por nombre', () => {
    const act = applyFilter(data, emptyFilter());
    expect(byType(act).map((b) => [b.label, b.count])).toEqual([['Camiseta', 2], ['Zapatos', 1]]);
    expect(byColor(act).map((b) => [b.label, b.count])).toEqual([['Azul', 2], ['Blanco', 1]]);
    expect(byColor(act)[0].swatch).toBe('#2f6fdd');
    expect(byColor([g({ id: 5, primaryColorId: 1, primaryColorName: 'Beige' }), g({ id: 6, primaryColorId: 2, primaryColorName: 'Ámbar' })]).map((b) => b.label)).toEqual(['Ámbar', 'Beige']);
  });

  it('por estado: de mejor a peor, con la nota de no utilizable', () => {
    const r = byCondition(applyFilter(data, emptyFilter()));
    expect(r.map((b) => [b.label, b.count, b.note])).toEqual([['★★★★☆', 2, undefined], ['★☆☆☆☆', 1, 'no utilizable']]);
  });

  it('por año: rellena años intermedios con 0 y cuenta las sin fecha aparte', () => {
    const r = byYear(applyFilter(data, { ...emptyFilter(), status: 'ALL' }));
    expect(r.columns.map((c) => [c.label, c.count])).toEqual([['2024', 2], ['2025', 0], ['2026', 1]]);
    expect(r.undated).toBe(1);
    expect(byYear([])).toEqual({ columns: [], undated: 0 });
    expect(byYear([data[2]])).toEqual({ columns: [], undated: 1 });
  });

  it('foldTail agrupa el resto en «Otros» solo si compensa', () => {
    const b = (n: number) => Array.from({ length: n }, (_, i) => ({ key: i, label: 'L' + i, count: 10 - i }));
    expect(foldTail(b(5), 5)).toHaveLength(5);
    expect(foldTail(b(6), 5)).toHaveLength(6); // un solo elemento sobrante: no se agrupa
    const r = foldTail(b(8), 5);
    expect(r).toHaveLength(6);
    expect(r[5]).toMatchObject({ label: 'Otros (3)', count: 5 + 4 + 3 });
  });

  it('KPIs: pendientes de revisión solo entre las activas', () => {
    const k = kpis(data, '2026-11-10');
    expect(k).toEqual({ total: 4, usable: 3, unusable: 1, due: 2 });
    // vencen la 1 (adquirida en 2024) y la 2 (enero, > 6 meses); la 3 se revisó hace días; la 4 está de baja
    expect(kpis([], '2026-11-10')).toEqual({ total: 0, usable: 0, unusable: 0, due: 0 });
  });

  it('detalle por tipo y subtipo con «—» para los que no tienen', () => {
    const r = detailRows(applyFilter(data, emptyFilter()));
    // «—» (sin subtipo) ordena antes que las letras
    expect(r).toEqual([
      { type: 'Camiseta', subtype: '—', total: 1, usable: 0, unusable: 1 },
      { type: 'Camiseta', subtype: 'Polo', total: 1, usable: 1, unusable: 0 },
      { type: 'Zapatos', subtype: 'Bota', total: 1, usable: 1, unusable: 0 },
    ]);
  });

  it('percent', () => {
    expect(percent(1, 3)).toBe(33);
    expect(percent(2, 3)).toBe(67);
    expect(percent(5, 0)).toBe(0);
  });
});
