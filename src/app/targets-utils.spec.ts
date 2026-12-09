import { TargetRow } from './api';
import { haveTone, light, shoppingText, subtypeLabel, targetName, toBuy } from './targets-utils';

const row = (o: Partial<TargetRow>): TargetRow => ({
  id: 1, typeId: 1, typeName: 'Camiseta', subtypeId: null, subtypeName: null, desiredQty: 10, have: 8, unusable: 0, missing: 2, ...o,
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
});

describe('subtypeLabel', () => {
  it('antepone el tipo al subtipo sin repetirlo', () => {
    expect(subtypeLabel('Pijama', 'Largo grueso')).toBe('Pijama largo grueso');
    expect(subtypeLabel('Pijama', 'Pijama corto')).toBe('Pijama corto');
    expect(subtypeLabel('Camiseta', 'UV')).toBe('Camiseta UV');
  });
});
