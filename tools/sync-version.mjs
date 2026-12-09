// Copia la versión de package.json a src/app/version.ts (versión visible en Ajustes).
import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const { version } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
writeFileSync(
  new URL('src/app/version.ts', root),
  `/** Versión de la app; la genera \`npm run version:sync\` a partir de package.json (no editar a mano). */\nexport const APP_VERSION = '${version}';\n`,
);
console.log('Versión sincronizada:', version);
