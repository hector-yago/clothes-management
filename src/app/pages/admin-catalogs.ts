import { CatalogKey } from '../api';

export interface Opt { value: string | number; label: string; }
export interface Col {
  key: string;
  label: string;
  kind: 'text' | 'int' | 'bool' | 'enum' | 'ref' | 'color';
  required?: boolean;
  options?: Opt[];
  /** 'types' = las opciones salen del catálogo de tipos (solo kind 'ref'). */
  refTo?: CatalogKey;
  default?: string | number | boolean | null;
}
export interface CatalogDef { key: CatalogKey; label: string; cols: Col[]; }

export const CATEGORY_OPTIONS: Opt[] = [
  { value: 'TOP', label: 'Parte superior' },
  { value: 'BOTTOM', label: 'Parte inferior' },
  { value: 'FOOTWEAR', label: 'Calzado' },
  { value: 'UNDERWEAR', label: 'Ropa interior' },
  { value: 'OUTERWEAR', label: 'Abrigo' },
  { value: 'ACCESSORY', label: 'Complemento' },
  { value: 'OTHER', label: 'Otros' },
];
export const SIZE_SYSTEM_OPTIONS: Opt[] = [
  { value: 'LETTER', label: 'Letras (S, M, L)' },
  { value: 'NUMERIC_EU', label: 'Numérica (EU)' },
  { value: 'SHOE_EU', label: 'Calzado (EU)' },
  { value: 'ONE', label: 'Talla única' },
];
export const FAMILY_OPTIONS: Opt[] = [
  { value: 'NEUTRAL', label: 'Neutro' },
  { value: 'WARM', label: 'Cálido' },
  { value: 'COOL', label: 'Frío' },
  { value: 'EARTH', label: 'Tierra' },
];

const NAME: Col = { key: 'name', label: 'Nombre', kind: 'text', required: true };
const SORT: Col = { key: 'sort', label: 'Orden', kind: 'int' };

export const CATALOGS: CatalogDef[] = [
  {
    key: 'types',
    label: 'Tipos',
    cols: [
      NAME,
      { key: 'category', label: 'Categoría', kind: 'enum', required: true, options: CATEGORY_OPTIONS, default: 'TOP' },
      { key: 'sizeSystem', label: 'Sistema de tallas', kind: 'enum', required: true, options: SIZE_SYSTEM_OPTIONS, default: 'LETTER' },
      SORT,
    ],
  },
  { key: 'subtypes', label: 'Subtipos', cols: [{ key: 'typeId', label: 'Tipo', kind: 'ref', required: true, refTo: 'types' }, NAME, SORT] },
  {
    key: 'colors',
    label: 'Colores',
    cols: [
      NAME,
      { key: 'hex', label: 'Color', kind: 'color', required: true, default: '#808080' },
      { key: 'family', label: 'Familia', kind: 'enum', options: FAMILY_OPTIONS },
      { key: 'isPattern', label: 'Es patrón', kind: 'bool', default: false },
      SORT,
    ],
  },
  {
    key: 'sizes',
    label: 'Tallas',
    cols: [
      { key: 'sizeSystem', label: 'Sistema de tallas', kind: 'enum', required: true, options: SIZE_SYSTEM_OPTIONS, default: 'LETTER' },
      NAME,
      SORT,
    ],
  },
  {
    key: 'conditions',
    label: 'Estados',
    cols: [
      NAME,
      { key: 'rank', label: 'Gravedad (mayor = peor)', kind: 'int', required: true },
      { key: 'usable', label: 'Utilizable', kind: 'bool', default: true },
    ],
  },
  { key: 'disposalReasons', label: 'Motivos de baja', cols: [NAME, SORT] },
  { key: 'seasons', label: 'Temporadas', cols: [NAME, SORT] },
  {
    key: 'formalities',
    label: 'Formalidad',
    cols: [NAME, { key: 'rank', label: 'Formalidad (mayor = más formal)', kind: 'int', required: true }],
  },
];
