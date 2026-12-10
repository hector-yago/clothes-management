import type { Category } from '../api';

/** Un tipo de prenda del catálogo con sus subtipos, en el orden en que se muestran. */
export interface TypeDef { name: string; category: Category; sizeSystem: 'LETTER' | 'NUMERIC_EU' | 'SHOE_EU' | 'ONE'; subtypes?: string[] }

/**
 * Catálogo de tipos y subtipos de la versión de datos 3 (migración 3). Es una copia fija: un cambio posterior
 * del catálogo añade otra constante y otra migración, no se edita esta una vez publicada.
 */
export const CATALOG_V3: TypeDef[] = [
  { name: 'Camiseta', category: 'TOP', sizeSystem: 'LETTER', subtypes: ['Manga corta', 'Manga larga', 'Tirantes / interior'] },
  { name: 'Polo', category: 'TOP', sizeSystem: 'LETTER', subtypes: ['Manga corta', 'Manga larga'] },
  { name: 'Camisa', category: 'TOP', sizeSystem: 'LETTER', subtypes: ['Vestir', 'Casual (Oxford, lino, franela)'] },
  { name: 'Jersey', category: 'TOP', sizeSystem: 'LETTER', subtypes: ['Cuello redondo', 'Cuello pico', 'Cuello alto / cisne'] },
  { name: 'Sudadera', category: 'TOP', sizeSystem: 'LETTER', subtypes: ['Sin capucha', 'Con capucha'] },
  { name: 'Capa intermedia', category: 'OUTERWEAR', sizeSystem: 'LETTER', subtypes: ['Cárdigan', 'Americana / blazer', 'Sobrecamisa'] },
  { name: 'Cazadora', category: 'OUTERWEAR', sizeSystem: 'LETTER', subtypes: ['Vaquera', 'Cuero', 'Bomber', 'Técnica / cortavientos'] },
  { name: 'Abrigo', category: 'OUTERWEAR', sizeSystem: 'LETTER', subtypes: ['Paño sastre', 'Trenca', 'Parka'] },
  { name: 'Acolchado / plumas', category: 'OUTERWEAR', sizeSystem: 'LETTER', subtypes: ['Corto', 'Largo'] },
  { name: 'Calcetines', category: 'UNDERWEAR', sizeSystem: 'SHOE_EU', subtypes: ['Invisibles', 'Tobilleros', 'Clásicos', 'Gruesos'] },
  { name: 'Calzoncillos', category: 'UNDERWEAR', sizeSystem: 'LETTER', subtypes: ['Boxers', 'Brief'] },
  { name: 'Zapatillas', category: 'FOOTWEAR', sizeSystem: 'SHOE_EU', subtypes: ['Deporte', 'Formales'] },
  { name: 'Zapatos', category: 'FOOTWEAR', sizeSystem: 'SHOE_EU' },
  { name: 'Botas', category: 'FOOTWEAR', sizeSystem: 'SHOE_EU' },
  { name: 'Sandalias', category: 'FOOTWEAR', sizeSystem: 'SHOE_EU' },
  { name: 'Chanclas', category: 'FOOTWEAR', sizeSystem: 'SHOE_EU', subtypes: ['Invierno', 'Verano', 'Dedo'] },
  { name: 'Cinturones', category: 'ACCESSORY', sizeSystem: 'ONE' },
  { name: 'Corbatas', category: 'ACCESSORY', sizeSystem: 'ONE' },
  { name: 'Pañuelos', category: 'ACCESSORY', sizeSystem: 'ONE' },
  { name: 'Guantes', category: 'ACCESSORY', sizeSystem: 'ONE' },
  { name: 'Bragas', category: 'ACCESSORY', sizeSystem: 'ONE' },
  { name: 'Gorros', category: 'ACCESSORY', sizeSystem: 'ONE' },
  { name: 'Mochilas', category: 'ACCESSORY', sizeSystem: 'ONE' },
  { name: 'Gafas de sol', category: 'ACCESSORY', sizeSystem: 'ONE' },
  { name: 'Relojes', category: 'ACCESSORY', sizeSystem: 'ONE' },
  { name: 'Pantalón corto', category: 'BOTTOM', sizeSystem: 'NUMERIC_EU', subtypes: ['Vaquero corto', 'Bermuda'] },
  { name: 'Pantalón largo', category: 'BOTTOM', sizeSystem: 'NUMERIC_EU', subtypes: ['Vaquero largo', 'Chino'] },
  { name: 'Corto', category: 'PAJAMAS', sizeSystem: 'LETTER' },
  { name: 'Mixto', category: 'PAJAMAS', sizeSystem: 'LETTER' },
  { name: 'Largo fino', category: 'PAJAMAS', sizeSystem: 'LETTER' },
  { name: 'Largo grueso', category: 'PAJAMAS', sizeSystem: 'LETTER' },
  { name: 'Chándal', category: 'SPORT', sizeSystem: 'LETTER' },
  { name: 'Bañadores', category: 'SPORT', sizeSystem: 'LETTER' },
  { name: 'Pantalón corto', category: 'SPORT', sizeSystem: 'LETTER' },
];

/** Catálogo de la versión de datos 4 (migración 4): el 3 más el tipo «Gorras» junto a «Gorros». */
export const CATALOG_V4: TypeDef[] = CATALOG_V3.flatMap((t) => (t.category === 'ACCESSORY' && t.name === 'Gorros'
  ? [t, { name: 'Gorras', category: 'ACCESSORY' as const, sizeSystem: 'ONE' as const }]
  : [t]));

/** Subtipos de la versión 5 por tipo (nombre propio completo) y nombres nuevos de los pijamas. */
const V5_SUBTYPES: Record<string, string[]> = {
  'Capa intermedia': ['Cárdigan', 'Americana', 'Sobrecamisa'],
  Abrigo: ['Paño sastre', 'Trenca', 'Parka'],
  'Acolchado / plumas': ['Plumas'],
  'Pantalón largo': ['Vaquero largo', 'Pantalón chino'],
};
const V5_PAJAMAS: Record<string, string> = { Corto: 'Pijama corto', Mixto: 'Pijama entretiempo', 'Largo fino': 'Pijama largo fino', 'Largo grueso': 'Pijama largo grueso' };

/** Catálogo de la versión de datos 5 (migración 5): subtipos renombrados, «Largo» de plumas fuera y pijamas con «Pijama» delante. */
export const CATALOG_V5: TypeDef[] = CATALOG_V4.map((t) => {
  if (t.category === 'PAJAMAS') return { ...t, name: V5_PAJAMAS[t.name] ?? t.name };
  const subs = t.category === 'OUTERWEAR' || t.category === 'BOTTOM' ? V5_SUBTYPES[t.name] : undefined;
  return subs ? { ...t, subtypes: subs } : t;
});

/** Catálogo de la versión de datos 7 (migración 7): «Jersey» y «Sudadera» sin subtipos. */
export const CATALOG_V7: TypeDef[] = CATALOG_V5.map((t) => (t.category === 'TOP' && (t.name === 'Jersey' || t.name === 'Sudadera') ? { ...t, subtypes: undefined } : t));

/**
 * Catálogo de la versión de datos 8 (migración 8): tipo «Camiseta técnica» (deporte), subtipo «Pantalón de vestir» en
 * «Pantalón largo» y subtipo «Chubasquero» en «Cazadora».
 */
export const CATALOG_V8: TypeDef[] = CATALOG_V7.flatMap((t): TypeDef[] => {
  if (t.category === 'BOTTOM' && t.name === 'Pantalón largo') return [{ ...t, subtypes: [...(t.subtypes ?? []), 'Pantalón de vestir'] }];
  if (t.category === 'OUTERWEAR' && t.name === 'Cazadora') return [{ ...t, subtypes: [...(t.subtypes ?? []), 'Chubasquero'] }];
  if (t.category === 'SPORT' && t.name === 'Pantalón corto') return [t, { name: 'Camiseta técnica', category: 'SPORT', sizeSystem: 'LETTER' }];
  return [t];
});

/** Catálogo de la versión de datos 10 (migración 10): subtipo «Polar» en «Capa intermedia». */
export const CATALOG_V10: TypeDef[] = CATALOG_V8.map((t) => (t.category === 'OUTERWEAR' && t.name === 'Capa intermedia' ? { ...t, subtypes: [...(t.subtypes ?? []), 'Polar'] } : t));

/** Catálogo vigente: el de la última migración. */
export const CATALOG: TypeDef[] = CATALOG_V10;
