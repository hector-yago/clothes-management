import { saveCatalogItem, listCatalog, removeCatalogItem } from './catalogs';
import { Doc } from './doc';
import { addReview, deleteGarment, saveGarment } from './garments';
import { addTarget, listTargets, removeTarget, setTargetColors, setTargetQty } from './targets';
import { base, fresh, id } from './test-helpers';

function garment(d: Doc, { type = 'Camiseta', subtype = null as string | null, cond = 'Bueno' } = {}): number {
  const typeId = id(d, 'garment_type', type);
  const system = d.tables.garment_type.find((t) => t['id'] === typeId)!['size_system'];
  return saveGarment(d, {
    ...base(d), typeId, subtypeId: subtype ? id(d, 'garment_subtype', subtype, (r) => r['type_id'] === typeId) : null,
    sizeId: d.tables.size.filter((s) => s['size_system'] === system).sort((a, b) => Number(a['sort']) - Number(b['sort']))[0]['id'] as number,
    conditionId: id(d, 'condition', cond),
  });
}
const target = (d: Doc, type: string, qty: number, subtype: string | null = null) => {
  const typeId = id(d, 'garment_type', type);
  return addTarget(d, { typeId, subtypeId: subtype ? id(d, 'garment_subtype', subtype, (r) => r['type_id'] === typeId) : null, desiredQty: qty });
};
const row = (d: Doc, type: string, subtype: string | null = null) => listTargets(d).find((r) => r.typeName === type && r.subtypeName === subtype)!;

describe('objetivos', () => {
  it('«tengo» cuenta solo prendas utilizables; las de mal estado se informan aparte', () => {
    const d = fresh();
    target(d, 'Camiseta', 5);
    garment(d); garment(d); garment(d, { cond: 'Usado' }); garment(d, { cond: 'Malo' });
    const eliminada = garment(d);
    deleteGarment(d, eliminada);
    garment(d, { type: 'Zapatos' });
    const r = row(d, 'Camiseta');
    expect([r.desiredQty, r.have, r.unusable, r.missing]).toEqual([5, 3, 1, 2]);
  });

  it('faltan nunca es negativo si hay de sobra', () => {
    const d = fresh();
    target(d, 'Pantalón largo', 1);
    garment(d, { type: 'Pantalón largo' }); garment(d, { type: 'Pantalón largo' });
    expect([row(d, 'Pantalón largo').have, row(d, 'Pantalón largo').missing]).toEqual([2, 0]);
  });

  it('objetivo de subtipo cuenta solo ese subtipo; el de tipo cuenta todos', () => {
    const d = fresh();
    target(d, 'Calcetines', 10);
    target(d, 'Calcetines', 6, 'Tobilleros');
    garment(d, { type: 'Calcetines', subtype: 'Tobilleros' });
    garment(d, { type: 'Calcetines', subtype: 'Clásicos' });
    garment(d, { type: 'Calcetines' });
    expect(row(d, 'Calcetines').have).toBe(3);
    expect(row(d, 'Calcetines', 'Tobilleros').have).toBe(1);
    expect(listTargets(d).map((r) => r.subtypeName)).toEqual([null, 'Tobilleros']);
  });

  it('el orden va por tipo y luego subtipo', () => {
    const d = fresh();
    target(d, 'Zapatos', 1);
    target(d, 'Camiseta', 1, 'Tirantes / interior');
    target(d, 'Camiseta', 1, 'Manga corta');
    target(d, 'Camiseta', 1);
    expect(listTargets(d).map((r) => `${r.typeName}/${r.subtypeName}`)).toEqual(
      ['Camiseta/null', 'Camiseta/Manga corta', 'Camiseta/Tirantes / interior', 'Zapatos/null']);
  });

  it('cambiar de estado una prenda a «Malo» reduce lo que tengo', () => {
    const d = fresh();
    target(d, 'Camiseta', 2);
    const g = garment(d);
    expect(row(d, 'Camiseta').have).toBe(1);
    addReview(d, g, { reviewedOn: '2026-05-01', conditionId: id(d, 'condition', 'Malo'), notes: null });
    const r = row(d, 'Camiseta');
    expect([r.have, r.unusable, r.missing]).toEqual([0, 1, 2]);
  });

  it('validaciones de alta', () => {
    const d = fresh();
    const camiseta = id(d, 'garment_type', 'Camiseta');
    expect(() => addTarget(d, null as never)).toThrow('Datos no válidos');
    expect(() => addTarget(d, { typeId: 9999, subtypeId: null, desiredQty: 1 })).toThrow('«Tipo» no existe');
    expect(() => addTarget(d, { typeId: camiseta, subtypeId: 9999, desiredQty: 1 })).toThrow('«Subtipo» no existe');
    expect(() => addTarget(d, { typeId: camiseta, subtypeId: id(d, 'garment_subtype', 'Bermuda'), desiredQty: 1 })).toThrow('no corresponde');
    for (const bad of [-1, 1.5, 1000, 'a', '', null]) {
      expect(() => addTarget(d, { typeId: camiseta, subtypeId: null, desiredQty: bad as never })).toThrow('entero entre 0 y 999');
    }
    target(d, 'Camiseta', 3);
    expect(() => target(d, 'Camiseta', 4)).toThrow('Ya hay un objetivo');
    target(d, 'Camiseta', 2, 'Tirantes / interior');
    expect(() => target(d, 'Camiseta', 2, 'Tirantes / interior')).toThrow('Ya hay un objetivo');
    expect(addTarget(d, { typeId: id(d, 'garment_type', 'Jersey'), subtypeId: '' as never, desiredQty: 1 })).toBeGreaterThan(0);
  });

  it('tipos y subtipos desactivados no admiten objetivos nuevos', () => {
    const d = fresh();
    const type = listCatalog(d, 'types').find((t) => t['name'] === 'Camisa')!;
    const sub = listCatalog(d, 'subtypes').find((s) => s['name'] === 'Tirantes / interior')!;
    saveCatalogItem(d, 'subtypes', { ...sub, active: false });
    expect(() => target(d, 'Camiseta', 1, 'Tirantes / interior')).toThrow('desactivado');
    saveCatalogItem(d, 'types', { ...type, active: false });
    expect(() => target(d, 'Camisa', 1)).toThrow('desactivado');
  });

  it('modificar y borrar', () => {
    const d = fresh();
    const t = target(d, 'Jersey', 3);
    setTargetQty(d, t, 0);
    expect([row(d, 'Jersey').desiredQty, row(d, 'Jersey').missing]).toEqual([0, 0]);
    expect(() => setTargetQty(d, t, -2)).toThrow('entero');
    expect(() => setTargetQty(d, 9999, 1)).toThrow('ya no existe');
    removeTarget(d, t);
    expect(listTargets(d)).toHaveLength(0);
    expect(() => removeTarget(d, t)).toThrow('ya no existe');
  });

  it('un tipo con objetivo no se puede borrar del catálogo', () => {
    const d = fresh();
    const t = saveCatalogItem(d, 'types', { name: 'Bufanda lana', category: 'ACCESSORY', sizeSystem: 'ONE' });
    addTarget(d, { typeId: t, subtypeId: null, desiredQty: 2 });
    expect(() => removeCatalogItem(d, 'types', t)).toThrow('en uso');
  });
});

describe('colores por objetivo', () => {
  it('guarda un color por prenda y marca cuáles cubren las prendas que tienes', () => {
    const d = fresh();
    const t = target(d, 'Camiseta', 3);
    const [blanco, negro, azul] = ['Blanco', 'Negro', 'Azul'].map((n) => id(d, 'color', n));
    garment(d); // la prenda de prueba (base) tiene un color principal fijo
    const own = d.tables.garment[0]['primary_color_id'] as number;
    setTargetColors(d, t, [blanco, negro, azul]);
    const r = row(d, 'Camiseta');
    expect(r.colors.map((c) => c.name)).toEqual(['Blanco', 'Negro', 'Azul']);
    expect(r.colors.map((c) => c.covered)).toEqual([blanco, negro, azul].map((c) => c === own));
  });

  it('una prenda de un subcolor (azul claro) cubre el color agrupador (azul), pero no al revés', () => {
    const d = fresh();
    const [azul, claro, marino] = ['Azul', 'Azul claro', 'Azul marino'].map((n) => id(d, 'color', n));
    expect(d.tables.color.find((c) => c['id'] === claro)!['parent_id']).toBe(azul);
    const t = target(d, 'Camiseta', 2);
    garment(d);
    d.tables.garment[0]['primary_color_id'] = claro;
    setTargetColors(d, t, [azul]);
    expect(row(d, 'Camiseta').colors.map((c) => c.covered)).toEqual([true]);
    setTargetColors(d, t, [azul, claro]); // el exacto se asigna primero: «Azul claro» no queda sin cubrir
    expect(row(d, 'Camiseta').colors.map((c) => c.covered)).toEqual([false, true]);
    d.tables.garment[0]['primary_color_id'] = azul;
    setTargetColors(d, t, [marino]); // el grupo no cubre a un subcolor concreto
    expect(row(d, 'Camiseta').colors.map((c) => c.covered)).toEqual([false]);
  });

  it('rechaza más colores que prendas, colores inexistentes y objetivos ausentes', () => {
    const d = fresh();
    const t = target(d, 'Camiseta', 1);
    const blanco = id(d, 'color', 'Blanco');
    expect(() => setTargetColors(d, t, [blanco, blanco])).toThrow('más colores');
    expect(() => setTargetColors(d, t, [9999])).toThrow('no existe');
    expect(() => setTargetColors(d, 9999, [])).toThrow('ya no existe');
    setTargetColors(d, t, []);
    expect(row(d, 'Camiseta').colors).toEqual([]);
  });
});
