import { CatalogKey, CatalogRow, GarmentDetail, GarmentSummary } from './api';

/** Datos y utilidades compartidas por los specs. */
const row = (o: Record<string, string | number | boolean | null>): CatalogRow =>
  ({ active: true, inUse: 0, ...o }) as CatalogRow;

export const LOOKUPS: Record<CatalogKey, CatalogRow[]> = {
  types: [
    row({ id: 1, name: 'Camiseta', sizeSystem: 'LETTER' }),
    row({ id: 2, name: 'Zapatos', sizeSystem: 'SHOE_EU' }),
    row({ id: 3, name: 'Cinturón', sizeSystem: 'ONE' }),
  ],
  subtypes: [
    row({ id: 10, typeId: 1, name: 'Polo' }),
    row({ id: 11, typeId: 2, name: 'Bota' }),
    row({ id: 12, typeId: 1, name: 'Antigua', active: false }),
  ],
  colors: [row({ id: 20, name: 'Azul', hex: '#2f6fdd' }), row({ id: 21, name: 'Blanco', hex: '#ffffff' })],
  sizes: [
    row({ id: 30, sizeSystem: 'LETTER', name: 'M' }),
    row({ id: 31, sizeSystem: 'LETTER', name: 'L' }),
    row({ id: 32, sizeSystem: 'SHOE_EU', name: '42' }),
    row({ id: 33, sizeSystem: 'ONE', name: 'Única' }),
  ],
  conditions: [
    row({ id: 40, name: 'Bueno', rank: 2, usable: true }),
    row({ id: 41, name: 'Malo', rank: 5, usable: false }),
  ],
  disposalReasons: [row({ id: 50, name: 'Desgaste' })],
  seasons: [row({ id: 60, name: 'Verano' }), row({ id: 61, name: 'Invierno' })],
  formalities: [row({ id: 70, name: 'Casual', rank: 2 })],
};

export function summary(o: Partial<GarmentSummary> = {}): GarmentSummary {
  return {
    id: 1, typeId: 1, subtypeId: 10, primaryColorId: 20, secondaryColorId: null, sizeId: 30, conditionId: 40,
    formalityId: null, acquiredOn: '2026-10-01', photoPath: null, notes: null, status: 'ACTIVE', discardedOn: null,
    disposalReasonId: null, createdAt: '2026-10-01 10:00:00', typeName: 'Camiseta', subtypeName: 'Polo',
    primaryColorName: 'Azul', primaryColorHex: '#2f6fdd', secondaryColorName: null, secondaryColorHex: null,
    sizeName: 'M', conditionName: 'Bueno', conditionUsable: true, conditionRank: 2, formalityName: null,
    formalityRank: null, disposalReasonName: null, lastReviewOn: null, seasonIds: [], typeCategory: 'TOP',
    primaryColorFamily: 'COOL', primaryColorIsPattern: false, secondaryColorFamily: null, secondaryColorIsPattern: null, ...o,
  };
}

export function detail(o: Partial<GarmentDetail> = {}): GarmentDetail {
  return { ...summary(), reviews: [], ...o };
}

export function stubMatchMedia(): void {
  window.matchMedia ??= (() => ({ matches: false, addEventListener: () => {} })) as unknown as typeof window.matchMedia;
}
