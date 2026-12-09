import { CATALOG_V3 } from './data/tree';

/** SVG propio (24×24, trazo con `currentColor`) para lo que no tiene emoji adecuado. Son constantes del código, no datos del usuario. */
const svg = (d: string) => `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const SVG_ICON = {
  teeShort: svg('<path d="M8.5 4 4 6.5 5.5 10 8 9v11h8V9l2.5 1L20 6.5 15.5 4c-.8 1.6-6.2 1.6-7 0z"/>'),
  teeLong: svg('<path d="M8.5 4 3.5 7 4 18l2.6-.4L7.6 10 8 20h8l.4-10 1 7.6 2.6.4.5-11-5-3c-.8 1.6-6.2 1.6-7 0z"/>'),
  hoodie: svg('<path d="M8 5 4 8l.8 11 3.2-.6V20h8v-1.6l3.2.6L20 8l-4-3"/><path d="M8 5c0 4.5 8 4.5 8 0"/><path d="M10.5 11.5V15M13.5 11.5V15"/>'),
  tie: svg('<path d="M10 3h4l-1 3h-2z"/><path d="M11 6 9 19l3 2 3-2-2-13"/>'),
  sandal: svg('<path d="M3 17.5h18"/><path d="M6 17.5c0-4 3-6.5 6-6.5s6 2.500 6 6.500"/><path d="M9.500 17.500v-5M14.500 17.500v-5"/>'),
  longCoat: svg('<path d="M8.500 3 5 6.500 6 21h12l1-14.500L15.500 3 12 7z"/><path d="M12 7v14M14.500 12h.01M14.500 16h.01"/>'),
} as const;

/** Icono de cada tipo, por «CATEGORÍA:nombre» (hay dos «Pantalón corto»). Emoji de hombre o neutros; SVG si no hay emoji adecuado. */
export const TYPE_ICON: Record<string, string> = {
  'TOP:Camiseta': '👕', 'TOP:Polo': '🏌️‍♂️', 'TOP:Camisa': '👔', 'TOP:Jersey': '🧶', 'TOP:Sudadera': '🏋️‍♂️',
  'OUTERWEAR:Capa intermedia': '🥼', 'OUTERWEAR:Cazadora': '🧥', 'OUTERWEAR:Abrigo': SVG_ICON.longCoat, 'OUTERWEAR:Acolchado / plumas': '☁️',
  'UNDERWEAR:Calcetines': '🧦', 'UNDERWEAR:Calzoncillos': '🩲',
  'FOOTWEAR:Zapatillas': '👟', 'FOOTWEAR:Zapatos': '👞', 'FOOTWEAR:Botas': '🥾', 'FOOTWEAR:Sandalias': SVG_ICON.sandal, 'FOOTWEAR:Chanclas': '🩴',
  'ACCESSORY:Cinturones': '🥋', 'ACCESSORY:Corbatas': SVG_ICON.tie, 'ACCESSORY:Pañuelos': '🧣', 'ACCESSORY:Guantes': '🧤', 'ACCESSORY:Bragas': '🥷',
  'ACCESSORY:Gorros': '🧢', 'ACCESSORY:Mochilas': '🎒', 'ACCESSORY:Gafas de sol': '🕶️', 'ACCESSORY:Relojes': '⌚',
  'BOTTOM:Pantalón corto': '🩳', 'BOTTOM:Pantalón largo': '👖',
  'PAJAMAS:Corto': '🌙', 'PAJAMAS:Mixto': '🌗', 'PAJAMAS:Largo fino': '🌌', 'PAJAMAS:Largo grueso': '🛏️',
  'SPORT:Chándal': '🏃‍♂️', 'SPORT:Bañadores': '🏊‍♂️', 'SPORT:Pantalón corto': '⚽',
};

/** Icono de cada subtipo, por «Tipo/Subtipo». */
export const SUBTYPE_ICON: Record<string, string> = {
  'Camiseta/Manga corta': SVG_ICON.teeShort, 'Camiseta/Manga larga': SVG_ICON.teeLong, 'Camiseta/Tirantes / interior': '🎽',
  'Polo/Manga corta': '⛳', 'Polo/Manga larga': '🏌️',
  'Camisa/Vestir': '💼', 'Camisa/Casual (Oxford, lino, franela)': '🌾',
  'Jersey/Cuello redondo': '⭕', 'Jersey/Cuello pico': '🔽', 'Jersey/Cuello alto / cisne': '🦒',
  'Sudadera/Sin capucha': '🏃🏽‍♂️', 'Sudadera/Con capucha': SVG_ICON.hoodie,
  'Capa intermedia/Cárdigan': '🍂', 'Capa intermedia/Americana / blazer': '🤵‍♂️', 'Capa intermedia/Sobrecamisa': '🧺',
  'Cazadora/Vaquera': '🤠', 'Cazadora/Cuero': '🏍️', 'Cazadora/Bomber': '✈️', 'Cazadora/Técnica / cortavientos': '💨',
  'Abrigo/Paño sastre': '🧵', 'Abrigo/Trenca': '🪢', 'Abrigo/Parka': '🌨️',
  'Acolchado / plumas/Corto': '🪶', 'Acolchado / plumas/Largo': '🐧',
  'Calcetines/Invisibles': '👻', 'Calcetines/Tobilleros': '🦶', 'Calcetines/Clásicos': '🏛️', 'Calcetines/Gruesos': '🐻',
  'Calzoncillos/Boxers': '🥊', 'Calzoncillos/Brief': '🔻',
  'Zapatillas/Deporte': '🎾', 'Zapatillas/Formales': '🕴️',
  'Chanclas/Invierno': '❄️', 'Chanclas/Verano': '☀️', 'Chanclas/Dedo': '🖐️',
  'Pantalón corto/Vaquero corto': '🌊', 'Pantalón corto/Bermuda': '🏖️',
  'Pantalón largo/Vaquero largo': '🔵', 'Pantalón largo/Chino': '🟤',
};

const FALLBACK = '🏷️';

export const typeIcon = (typeName: string, category: string): string => TYPE_ICON[`${category}:${typeName}`] ?? FALLBACK;

/** Icono del subtipo; si no lo conoce, el de su tipo. */
export const subtypeIcon = (subtypeName: string, typeName: string, category: string): string =>
  SUBTYPE_ICON[`${typeName}/${subtypeName}`] ?? typeIcon(typeName, category);

/** Todos los iconos del catálogo (tipos y subtipos) con su nombre, para comprobar que ninguno falta ni se repite. */
export function catalogIcons(): { name: string; icon: string | undefined }[] {
  return CATALOG_V3.flatMap((t) => [
    { name: `${t.category}:${t.name}`, icon: TYPE_ICON[`${t.category}:${t.name}`] },
    ...(t.subtypes ?? []).map((s) => ({ name: `${t.name}/${s}`, icon: SUBTYPE_ICON[`${t.name}/${s}`] })),
  ]);
}
