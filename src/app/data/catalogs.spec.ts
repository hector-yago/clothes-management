import { CatalogRow } from '../api';
import { listCatalog, removeCatalogItem, saveCatalogItem } from './catalogs';
import { Doc, findRow, newDoc } from './doc';

const names = (d: Doc, key: string) => listCatalog(d, key).map((r) => r['name']);
const byName = (d: Doc, key: string, name: string): CatalogRow => listCatalog(d, key).find((r) => r['name'] === name)!;

function addGarment(d: Doc, over: Record<string, number | null> = {}): number {
  const id = d.tables.garment.length + 1;
  d.tables.garment.push({
    id, type_id: byName(d, 'types', 'Camiseta').id, subtype_id: null, primary_color_id: byName(d, 'colors', 'Azul').id,
    secondary_color_id: null, size_id: null, condition_id: byName(d, 'conditions', 'Bueno').id, formality_id: null,
    status: 'ACTIVE', ...over,
  } as never);
  return id;
}

describe('catálogos', () => {
  it('el documento nuevo trae la semilla', () => {
    const d = newDoc();
    expect(names(d, 'types')).toContain('Calcetines');
    expect(names(d, 'colors')).toContain('A rayas');
    expect(byName(d, 'conditions', 'Malo')['usable']).toBe(false);
    expect(listCatalog(d, 'subtypes').some((s) => s['name'] === 'Tobilleros')).toBe(true);
    expect(newDoc()).not.toBe(d); // cada documento es independiente
  });

  it('alta: nombre obligatorio, recorte y orden automático', () => {
    const d = newDoc();
    expect(() => saveCatalogItem(d, 'seasons', { name: '  ' })).toThrow('Falta «Nombre»');
    const id = saveCatalogItem(d, 'seasons', { name: '  Monzón ' });
    const row = listCatalog(d, 'seasons').find((r) => r.id === id)!;
    expect(row['name']).toBe('Monzón');
    expect(row['sort']).toBe(6);
    expect(row.active).toBe(true);
  });

  it('nombre duplicado (sin distinguir mayúsculas) da mensaje claro; en tallas cuenta el sistema', () => {
    const d = newDoc();
    expect(() => saveCatalogItem(d, 'seasons', { name: 'verano' })).toThrow('Ya existe');
    expect(() => saveCatalogItem(d, 'sizes', { sizeSystem: 'LETTER', name: 'M' })).toThrow('Ya existe');
    expect(saveCatalogItem(d, 'sizes', { sizeSystem: 'ONE', name: 'M' })).toBeGreaterThan(0);
  });

  it('validaciones de enum, color, entero, referencia y catálogo', () => {
    const d = newDoc();
    expect(() => saveCatalogItem(d, 'types', { name: 'X', category: 'NOPE', sizeSystem: 'ONE' })).toThrow('no válido');
    expect(() => saveCatalogItem(d, 'colors', { name: 'X', hex: 'rojo' })).toThrow('#rrggbb');
    expect(() => saveCatalogItem(d, 'conditions', { name: 'X', rank: 'a' })).toThrow('entero');
    expect(() => saveCatalogItem(d, 'subtypes', { name: 'X', typeId: 9999 })).toThrow('no existe');
    expect(() => saveCatalogItem(d, 'nope', { name: 'X' })).toThrow('Catálogo no válido');
    expect(() => listCatalog(d, '__proto__')).toThrow('Catálogo no válido');
    expect(() => saveCatalogItem(d, 'seasons', { name: 'x'.repeat(61) })).toThrow('60 caracteres');
    expect(() => saveCatalogItem(d, 'seasons', null as never)).toThrow('Datos no válidos');
  });

  it('edición y desactivación', () => {
    const d = newDoc();
    const color = byName(d, 'colors', 'Rosa');
    saveCatalogItem(d, 'colors', { ...color, hex: '#FF99CC', active: false });
    const after = listCatalog(d, 'colors').find((c) => c.id === color.id)!;
    expect(after['hex']).toBe('#ff99cc');
    expect(after.active).toBe(false);
    expect(after['sort']).toBe(color['sort']);
    expect(() => saveCatalogItem(d, 'colors', { ...color, id: 99999 })).toThrow('ya no existe');
  });

  it('borrado: libre si no se usa, bloqueado si está en uso', () => {
    const d = newDoc();
    const id = saveCatalogItem(d, 'seasons', { name: 'Temp' });
    removeCatalogItem(d, 'seasons', id);
    expect(names(d, 'seasons')).not.toContain('Temp');
    addGarment(d);
    const type = byName(d, 'types', 'Camiseta');
    expect(type.inUse).toBeGreaterThan(0);
    expect(() => removeCatalogItem(d, 'types', type.id)).toThrow('en uso');
    const azul = byName(d, 'colors', 'Azul');
    expect(azul.inUse).toBe(1);
    expect(() => removeCatalogItem(d, 'colors', azul.id)).toThrow('en uso');
    expect(() => removeCatalogItem(d, 'colors', 99999)).toThrow('ya no existe');
  });

  it('el uso cuenta subtipos, objetivos, revisiones, temporadas, motivos, formalidad y talla', () => {
    const d = newDoc();
    const cam = byName(d, 'types', 'Camisa');
    expect(() => removeCatalogItem(d, 'types', cam.id)).toThrow('en uso'); // tiene subtipos
    const verano = byName(d, 'seasons', 'Verano');
    d.tables.garment_season.push({ garment_id: 1, season_id: verano.id } as never);
    expect(byName(d, 'seasons', 'Verano').inUse).toBe(1);
    const sub = byName(d, 'subtypes', 'Tirantes / interior');
    d.tables.target.push({ id: 1, type_id: byName(d, 'types', 'Camiseta').id, subtype_id: sub.id, desired_qty: 2 } as never);
    expect(byName(d, 'subtypes', 'Tirantes / interior').inUse).toBe(1);
    d.tables.review.push({ id: 1, garment_id: 1, condition_id: byName(d, 'conditions', 'Usado').id } as never);
    expect(byName(d, 'conditions', 'Usado').inUse).toBe(1);
    const g = addGarment(d, { formality_id: byName(d, 'formalities', 'Casual').id as number, disposal_reason_id: byName(d, 'disposalReasons', 'Talla').id as number, size_id: byName(d, 'sizes', 'XS').id as number });
    expect(g).toBe(1);
    expect(byName(d, 'formalities', 'Casual').inUse).toBe(1);
    expect(byName(d, 'disposalReasons', 'Talla').inUse).toBe(1);
    expect(byName(d, 'sizes', 'XS').inUse).toBe(1);
  });

  it('sistema de tallas y tipo del subtipo: bloqueados si hay prendas, editables si no', () => {
    const d = newDoc();
    const type = byName(d, 'types', 'Camiseta');
    const free = byName(d, 'types', 'Camisa');
    saveCatalogItem(d, 'types', { ...free, sizeSystem: 'ONE' });
    expect(findRow(d, 'garment_type', free.id)!['size_system']).toBe('ONE');
    addGarment(d);
    expect(() => saveCatalogItem(d, 'types', { ...type, sizeSystem: 'ONE' })).toThrow('Sistema de tallas');
    saveCatalogItem(d, 'types', { ...type, name: 'Camiseta básica' });
    expect(names(d, 'types')).toContain('Camiseta básica');
  });

  it('ordena por columnas numéricas y por nombre con acentos', () => {
    const d = newDoc();
    const sizes = listCatalog(d, 'sizes').map((s) => `${s['sizeSystem']}:${s['name']}`);
    expect(sizes.indexOf('LETTER:XS')).toBeLessThan(sizes.indexOf('LETTER:XXL'));
    expect(listCatalog(d, 'conditions').map((c) => c['name'])).toEqual(['Nuevo', 'Bueno', 'Usado', 'Desgastado', 'Malo']);
  });
});
