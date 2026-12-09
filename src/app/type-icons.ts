import { CATALOG_V3 } from './data/tree';

/** Icono (emoji) de cada tipo de prenda del catálogo, por nombre. */
export const TYPE_ICON: Record<string, string> = {
  'Camiseta': '👕', 'Polo': '👕', 'Camisa': '👔', 'Jersey': '🧶', 'Sudadera': '🧥',
  'Capa intermedia': '🧥', 'Cazadora': '🧥', 'Abrigo': '🧥', 'Acolchado / plumas': '🧥',
  'Calcetines': '🧦', 'Calzoncillos': '🩲',
  'Zapatillas': '👟', 'Zapatos': '👞', 'Botas': '🥾', 'Sandalias': '👡', 'Chanclas': '🩴',
  'Cinturones': '🪢', 'Corbatas': '👔', 'Pañuelos': '🧣', 'Guantes': '🧤', 'Bragas': '🧣', 'Gorros': '🧢',
  'Mochilas': '🎒', 'Gafas de sol': '🕶️', 'Relojes': '⌚',
  'Pantalón corto': '🩳', 'Pantalón largo': '👖',
  'Corto': '🌙', 'Mixto': '🌙', 'Largo fino': '🌙', 'Largo grueso': '🌙',
  'Chándal': '🏃', 'Bañadores': '🩱',
};

/** Icono (emoji) de cada subtipo, por nombre; los nombres repetidos entre tipos comparten icono. */
export const SUBTYPE_ICON: Record<string, string> = {
  'Manga corta': '👕', 'Manga larga': '👚', 'Tirantes / interior': '🎽',
  'Vestir': '👔', 'Casual (Oxford, lino, franela)': '👕',
  'Cuello redondo': '⭕', 'Cuello pico': '🔽', 'Cuello alto / cisne': '🦢',
  'Sin capucha': '🧥', 'Con capucha': '🧥',
  'Cárdigan': '🧶', 'Americana / blazer': '🤵', 'Sobrecamisa': '👕',
  'Vaquera': '👖', 'Cuero': '🏍️', 'Bomber': '✈️', 'Técnica / cortavientos': '💨',
  'Paño sastre': '🧵', 'Trenca': '🪵', 'Parka': '❄️',
  'Corto': '🩳', 'Largo': '📏',
  'Invisibles': '👻', 'Tobilleros': '🦶', 'Clásicos': '🧦', 'Gruesos': '🧶',
  'Boxers': '🩲', 'Brief': '🩲',
  'Deporte': '🏃', 'Formales': '👞',
  'Invierno': '❄️', 'Verano': '☀️', 'Dedo': '🩴',
  'Vaquero corto': '🩳', 'Bermuda': '🏖️', 'Vaquero largo': '👖', 'Chino': '👖',
};

const FALLBACK = '🏷️';

export const typeIcon = (typeName: string): string => TYPE_ICON[typeName] ?? FALLBACK;

/** Icono del subtipo; si no lo conoce, el de su tipo. */
export const subtypeIcon = (subtypeName: string, typeName: string): string => SUBTYPE_ICON[subtypeName] ?? typeIcon(typeName);

/** Nombres del catálogo sin icono propio (para el test). */
export function missingIcons(): string[] {
  return CATALOG_V3.flatMap((t) => [
    ...(TYPE_ICON[t.name] ? [] : [t.name]),
    ...(t.subtypes ?? []).filter((s) => !SUBTYPE_ICON[s]).map((s) => `${t.name} · ${s}`),
  ]);
}
