import { CATALOG } from './data/tree';

/** SVG propio (24×24, trazo con `currentColor`) para lo que no tiene emoji adecuado. Son constantes del código, no datos del usuario. */
const svg = (d: string) => `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

// Pijamas: camiseta/camisa arriba y pantalón abajo, cada variante con su largo.
const PJ_TOP_SHORT = 'M8 2 4.500 4l1 2.500L8 6v4h8V6l2.500.5 1-2.500L16 2c-1 1.200-7 1.200-8 0z';
const PJ_TOP_LONG = 'M8 2 3.500 4 4 11l2.500-.3L7 6.500V10h10V6.500l.5 4.200 2.500.3.500-7L16 2c-1 1.200-7 1.200-8 0z';
const PJ_SHORTS = 'M8 12h8l.5 6h-3.500l-1-3-1 3H7.500z';
const PJ_LONG = 'M8 12h8l-.5 10h-3l-.5-6-.5 6h-3z';

export const SVG_ICON = {
  polo: svg('<path d="M8.500 4 4 6.500 5.500 10 8 9v11h8V9l2.500 1L20 6.500 15.500 4"/><path d="M8.500 4 10.500 7 12 6l1.500 1 2-3"/><path d="M12 6v6M12 8.500h.01M12 10.500h.01"/>'),
  jersey: svg('<path d="M8 4.500 3.500 8l1 10 3-.5V20h9v-2.500l3 .5 1-10L16 4.500"/><path d="M8 4.500c1 2.500 7 2.500 8 0"/><path d="M7.500 17.500h9M4.500 15.500l3 .3M19.500 15.500l-3 .3"/>'),
  hoodie: svg('<path d="M8 5 4 8l.8 11 3.200-.6V20h8v-1.600l3.200.6L20 8l-4-3"/><path d="M8 5c0 4.500 8 4.500 8 0"/><path d="M10.500 10.500V13.500M13.500 10.500V13.500"/><path d="M9 16h6l-.5 2.500h-5z"/>'),
  blazer: svg('<path d="M9 3 4 6l-1 14h7l2-9 2 9h7L20 6l-5-3"/><path d="M9 3l3 8 3-8"/><path d="M12 15h.01M12 18h.01"/>'),
  jacket: svg('<path d="M8.500 4 3.500 7l1 11 3-.5V19h9v-1.500l3 .5 1-11-5-3"/><path d="M8.500 4l3.500 2.500L15.500 4"/><path d="M12 6.500V19M7.500 16.500h9M9 14h1.500M13.500 14H15"/>'),
  longCoat: svg('<path d="M8.500 3 5 6.500 6 22h12l1-15.500L15.500 3 12 8z"/><path d="M12 8v14M14.500 12h.01M14.500 16h.01"/>'),
  puffer: svg('<path d="M8.500 4 3.500 7l1 11 3-.5V20h9v-2.500l3 .5 1-11-5-3"/><path d="M9 4v2h6V4"/><path d="M7.500 10h9M7.500 14h9"/>'),
  sandal: svg('<path d="M12 3c-3 0-4.500 3-4.500 7 0 3 1 4.500 1 7.500 0 2.500 1.500 3.500 3.500 3.500s3.500-1 3.500-3.500c0-3 1-4.500 1-7.500 0-4-1.500-7-4.500-7z"/><path d="M8 9.500c2.500-1.500 5.500-1.500 8 0"/><path d="M8.500 14c2-1 5-1 7 0"/>'),
  belt: svg('<path d="M2 9h20v6H2z"/><path d="M9 7h6v10H9z"/><path d="M12 12h.01M17 12h.01M19.500 12h.01"/>'),
  gaiter: svg('<ellipse cx="12" cy="6" rx="6" ry="2"/><path d="M6 6v10c0 2.500 12 2.500 12 0V6"/><path d="M6 11c0 2 12 2 12 0"/>'),
  beanie: svg('<path d="M5.500 15c0-6 3-9 6.500-9s6.500 3 6.500 9"/><path d="M4.500 15h15v4h-15z"/><circle cx="12" cy="4.500" r="1.500"/><path d="M9 15v4M12 15v4M15 15v4"/>'),
  cap: svg('<path d="M4.500 15c0-5.500 3-9 7-9s7 3.500 7 9z"/><path d="M11.500 6V5M11.500 6c-2 2-2.500 5-2.500 9"/><path d="M18.500 15c2 .3 3 .8 3 1.800-4 0-9-.3-17-.3V15"/>'),
  tie: svg('<path d="M10 3h4l-1 3h-2z"/><path d="M11 6 9 19l3 2 3-2-2-13"/>'),
  pajamas: svg(`<path d="${PJ_TOP_LONG}"/><path d="${PJ_LONG}"/><path d="M12 3.500l-1 2 1 1 1-1z"/>`),
  pajamasShort: svg(`<path d="${PJ_TOP_SHORT}"/><path d="${PJ_SHORTS}"/>`),
  pajamasMixed: svg(`<path d="${PJ_TOP_SHORT}"/><path d="${PJ_LONG}"/>`),
  pajamasThin: svg(`<path d="${PJ_TOP_LONG}"/><path d="${PJ_LONG}"/>`),
  pajamasThick: svg(`<path d="${PJ_TOP_LONG}"/><path d="${PJ_LONG}"/><path d="M8.500 5h7M8.500 8h7M9 15h6M9 18h6"/>`),
  sport: svg('<path d="M8 3v6L6.500 21h11L16 9V3h-2c0 1.500-1 2.500-2 2.500S10 4.500 10 3z"/><path d="M12 10v7"/>'),
  tracksuit: svg('<path d="M8.500 4 3.500 7l1 11 3-.5V20h9v-2.500l3 .5 1-11-5-3"/><path d="M9 4v2.500h6V4"/><path d="M12 6.500V20"/><path d="M5.500 9.500l.7 5M18.500 9.500l-.7 5"/>'),
  sportShorts: svg('<path d="M5 5h14l1 14h-6l-2-7-2 7H4z"/><path d="M5 8h14"/><path d="M6.700 10l-.6 7M17.300 10l.6 7"/>'),
} as const;

/** Icono de cada tipo, por «CATEGORÍA:nombre» (hay dos «Pantalón corto»). Emoji de hombre o neutros; SVG si no hay emoji adecuado. */
export const TYPE_ICON: Record<string, string> = {
  'TOP:Camiseta': '👕', 'TOP:Polo': SVG_ICON.polo, 'TOP:Camisa': '👔', 'TOP:Jersey': SVG_ICON.jersey, 'TOP:Sudadera': SVG_ICON.hoodie,
  'OUTERWEAR:Capa intermedia': SVG_ICON.blazer, 'OUTERWEAR:Cazadora': SVG_ICON.jacket, 'OUTERWEAR:Abrigo': SVG_ICON.longCoat, 'OUTERWEAR:Acolchado / plumas': SVG_ICON.puffer,
  'UNDERWEAR:Calcetines': '🧦', 'UNDERWEAR:Calzoncillos': '🩲',
  'FOOTWEAR:Zapatillas': '👟', 'FOOTWEAR:Zapatos': '👞', 'FOOTWEAR:Botas': '🥾', 'FOOTWEAR:Sandalias': SVG_ICON.sandal, 'FOOTWEAR:Chanclas': '🩴',
  'ACCESSORY:Cinturones': SVG_ICON.belt, 'ACCESSORY:Corbatas': SVG_ICON.tie, 'ACCESSORY:Pañuelos': '🧣', 'ACCESSORY:Guantes': '🧤', 'ACCESSORY:Bragas': SVG_ICON.gaiter,
  'ACCESSORY:Gorros': SVG_ICON.beanie, 'ACCESSORY:Gorras': SVG_ICON.cap, 'ACCESSORY:Mochilas': '🎒', 'ACCESSORY:Gafas de sol': '🕶️', 'ACCESSORY:Relojes': '⌚',
  'BOTTOM:Pantalón corto': '🩳', 'BOTTOM:Pantalón largo': '👖',
  'PAJAMAS:Corto': SVG_ICON.pajamasShort, 'PAJAMAS:Mixto': SVG_ICON.pajamasMixed, 'PAJAMAS:Largo fino': SVG_ICON.pajamasThin, 'PAJAMAS:Largo grueso': SVG_ICON.pajamasThick,
  'SPORT:Chándal': SVG_ICON.tracksuit, 'SPORT:Bañadores': '🏊‍♂️', 'SPORT:Pantalón corto': SVG_ICON.sportShorts,
};

const FALLBACK = '🏷️';

export const typeIcon = (typeName: string, category: string): string => TYPE_ICON[`${category}:${typeName}`] ?? FALLBACK;

/** Todos los iconos de tipo del catálogo con su nombre, para comprobar que ninguno falta ni se repite. Los subtipos no llevan icono. */
export function catalogIcons(): { name: string; icon: string | undefined }[] {
  return CATALOG.map((t) => ({ name: `${t.category}:${t.name}`, icon: TYPE_ICON[`${t.category}:${t.name}`] }));
}
