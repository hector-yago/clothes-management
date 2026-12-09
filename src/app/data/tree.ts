import type { Category } from '../api';

/** Un tipo de prenda del catálogo con sus subtipos, en el orden en que se muestran. */
export interface TypeDef { name: string; category: Category; sizeSystem: 'LETTER' | 'NUMERIC_EU' | 'SHOE_EU' | 'ONE'; subtypes?: string[] }

/**
 * Catálogo de tipos y subtipos de la versión de datos 3 (migración 3). Es una copia fija: un cambio posterior
 * del catálogo añade otra constante y otra migración, no se edita esta una vez publicada.
 */
export const CATALOG_V3: TypeDef[] = [
  { name: 'Camiseta', category: 'TOP', sizeSystem: 'LETTER', subtypes: ['Manga corta', 'Manga larga', 'Tirantes', 'Cuello redondo', 'Cuello pico', 'Polo'] },
  { name: 'Camisa', category: 'TOP', sizeSystem: 'LETTER', subtypes: ['Manga corta', 'Manga larga'] },
  { name: 'Jersey', category: 'TOP', sizeSystem: 'LETTER', subtypes: ['Cuello redondo', 'Cuello pico', 'Cuello alto', 'Cárdigan'] },
  { name: 'Sudadera', category: 'TOP', sizeSystem: 'LETTER', subtypes: ['Con capucha', 'Sin capucha'] },
  { name: 'Calcetines', category: 'UNDERWEAR', sizeSystem: 'SHOE_EU', subtypes: ['Invisibles', 'Tobilleros', 'Clásicos', 'Gruesos'] },
  { name: 'Calzoncillos', category: 'UNDERWEAR', sizeSystem: 'LETTER', subtypes: ['Boxers', 'Brief'] },
  { name: 'Corto', category: 'PAJAMAS', sizeSystem: 'LETTER' },
  { name: 'Mixto', category: 'PAJAMAS', sizeSystem: 'LETTER' },
  { name: 'Largo fino', category: 'PAJAMAS', sizeSystem: 'LETTER' },
  { name: 'Largo grueso', category: 'PAJAMAS', sizeSystem: 'LETTER' },
  { name: 'Cinturones', category: 'ACCESSORY', sizeSystem: 'ONE' },
  { name: 'Corbatas', category: 'ACCESSORY', sizeSystem: 'ONE' },
  { name: 'Pañuelos', category: 'ACCESSORY', sizeSystem: 'ONE' },
  { name: 'Guantes', category: 'ACCESSORY', sizeSystem: 'ONE' },
  { name: 'Bragas', category: 'ACCESSORY', sizeSystem: 'ONE' },
  { name: 'Gorros', category: 'ACCESSORY', sizeSystem: 'ONE' },
  { name: 'Mochilas', category: 'ACCESSORY', sizeSystem: 'ONE' },
  { name: 'Gafas de sol', category: 'ACCESSORY', sizeSystem: 'ONE' },
  { name: 'Relojes', category: 'ACCESSORY', sizeSystem: 'ONE' },
  { name: 'Zapatillas', category: 'FOOTWEAR', sizeSystem: 'SHOE_EU', subtypes: ['Deporte', 'Formales'] },
  { name: 'Zapatos', category: 'FOOTWEAR', sizeSystem: 'SHOE_EU' },
  { name: 'Botas', category: 'FOOTWEAR', sizeSystem: 'SHOE_EU' },
  { name: 'Sandalias', category: 'FOOTWEAR', sizeSystem: 'SHOE_EU' },
  { name: 'Chanclas', category: 'FOOTWEAR', sizeSystem: 'SHOE_EU', subtypes: ['Invierno', 'Verano', 'Dedo'] },
  { name: 'Pantalón corto', category: 'BOTTOM', sizeSystem: 'NUMERIC_EU', subtypes: ['Vaquero corto', 'Bermuda'] },
  { name: 'Pantalón largo', category: 'BOTTOM', sizeSystem: 'NUMERIC_EU', subtypes: ['Vaquero largo', 'Chino'] },
  { name: 'Chándal', category: 'SPORT', sizeSystem: 'LETTER' },
  { name: 'Bañadores', category: 'SPORT', sizeSystem: 'LETTER' },
  { name: 'Pantalón corto', category: 'SPORT', sizeSystem: 'LETTER' },
  { name: 'Capa intermedia', category: 'OUTERWEAR', sizeSystem: 'LETTER', subtypes: ['Cárdigan', 'Americana / blazer', 'Sobrecamisa'] },
  { name: 'Cazadora', category: 'OUTERWEAR', sizeSystem: 'LETTER', subtypes: ['Vaquera', 'Cuero', 'Bomber', 'Técnica / cortavientos'] },
  { name: 'Abrigo', category: 'OUTERWEAR', sizeSystem: 'LETTER', subtypes: ['Paño sastre', 'Trenca', 'Parka'] },
  { name: 'Acolchado / plumas', category: 'OUTERWEAR', sizeSystem: 'LETTER', subtypes: ['Corto', 'Largo'] },
];
