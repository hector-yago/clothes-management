import { GarmentInput } from '../api';
import { Doc, Row, TableName, newDoc } from './doc';

/** Ayudas para los specs de datos: buscar ids por nombre y construir prendas válidas. */
export const fresh = (): Doc => newDoc();

export function id(d: Doc, table: TableName, name: string, where: (r: Row) => boolean = () => true): number {
  const r = d.tables[table].find((x) => x['name'] === name && where(x));
  if (!r) throw new Error(`No hay ${table} «${name}»`);
  return r['id'] as number;
}

export function base(d: Doc, over: Partial<GarmentInput> = {}): GarmentInput {
  const typeId = id(d, 'garment_type', 'Camiseta');
  return {
    id: null, typeId,
    subtypeId: id(d, 'garment_subtype', 'Manga corta', (r) => r['type_id'] === typeId),
    primaryColorId: id(d, 'color', 'Azul'), secondaryColorId: null,
    sizeId: id(d, 'size', 'M', (r) => r['size_system'] === 'LETTER'),
    conditionId: id(d, 'condition', 'Bueno'), formalityId: null, acquiredOn: '2026-01-15', notes: null, seasonIds: [], ...over,
  };
}
