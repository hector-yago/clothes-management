# Arquitectura

PWA **Angular** para iPhone, local y sin nube: los datos viven en el dispositivo (**IndexedDB**) y la app se sirve como ficheros estáticos desde GitHub Pages. Decisiones de fondo en [ADR 0002](adr/0002-armario-pasa-a-pwa.md) (el [ADR 0001](adr/0001-stack-y-modelo.md) describe la versión de escritorio anterior); modelo en [modelo-datos.md](modelo-datos.md); reglas del asesor en [asesor-reglas.md](asesor-reglas.md).

> **Transición**: la carpeta `electron/` (versión de escritorio 0.1 y su exportador `npm run export:pwa`) sigue en el repositorio solo hasta que los datos del PC estén migrados a la PWA (tarea T14). No forma parte de la app publicada.

## Capas y módulos

```
Pantallas (src/app/pages) ──► Store ──► Api.bridge = DataService ──► DocStorage (IndexedDB) 
                                              └──► lógica pura (garments, targets, backup, csv, zip, photos)
```

| Módulo | Responsabilidad |
|---|---|
| `src/app/app.*` | Shell móvil: barra de pestañas inferior (Armario, Objetivos, Asesor, Estadísticas, Más), safe-area, aviso de versión nueva |
| `src/app/store.ts` | Estado compartido: ajustes, tema, desplegables, mensajes |
| `src/app/api.ts` | Interfaz `Bridge` (contrato de datos de las pantallas) |
| `src/app/data/data-service.ts` | Implementa `Bridge` sobre un documento JSON; cada operación se aplica a una copia y se guarda de forma atómica |
| `src/app/data/storage.ts` | `DocStorage`: IndexedDB (documento, fotos como Blob, copias automáticas) o memoria en pruebas |
| `src/app/data/doc.ts`, `migrations.ts`, `validate.ts` | Documento versionado, migraciones numeradas con fixture, validación de lo importado |
| `src/app/data/garments.ts`, `targets.ts`, `catalogs.ts` | Reglas de prendas, revisiones, bajas, objetivos y desplegables |
| `src/app/data/photos.ts` | Captura, validación (JPG/PNG ≤ 25 MB), reducción a 1600 px y miniatura |
| `src/app/data/csv.ts`, `zip.ts`, `backup.ts`, `files.ts` | CSV seguro, ZIP propio y estricto, copia/restauración, Web Share o descarga |
| `src/app/advisor/rules.ts` | Motor de reglas del asesor (puro, sin Angular) |
| `src/app/*-utils.ts` | Lógica pura de revisiones, objetivos y estadísticas |
| `src/app/update.ts` | Aviso «Hay una versión nueva» sobre `SwUpdate` |
| `public/` y `ngsw-config.json` | Manifest, iconos (180/192/512) y caché versionada del service worker |

Las rutas usan `#` (`withHashLocation`) para que GitHub Pages no necesite reescrituras.

## Datos en el dispositivo

IndexedDB guarda un único documento JSON versionado (`DOC_VERSION`), las fotos (original reducida + miniatura) como Blob y las 7 últimas copias automáticas del documento (sin fotos). Se pide `navigator.storage.persist()` al arrancar y **Ajustes** muestra si hay protección, el espacio usado y la cuota. Safari puede purgar datos de una web no instalada: por eso la instalación en pantalla de inicio, el aviso si pasan más de 14 días sin exportar y las copias ZIP.

## Copia y restauración

ZIP con el documento, `photos/*` y `backup-info.json`; se comparte con Web Share (Archivos/iCloud) o se descarga. Restaurar: valida el ZIP (nombres en lista blanca, tamaños, CRC, límites) → valida y migra el documento → guarda una copia automática de lo actual → aplica; si falla, vuelve atrás. Acepta también la exportación del PC (formato en [formato-exportacion.md](formato-exportacion.md)).

## Seguridad aplicada

- Sin backend, sin red de datos ni telemetría; `connect-src 'self'`.
- CSP por `<meta>`: `default-src 'self'; script-src 'self'` (sin `unsafe-eval` ni scripts en línea; por eso `inlineCritical` está desactivado), `img-src 'self' data: blob:`, `manifest-src` y `worker-src 'self'`. Revisarla al añadir recursos.
- Todo lo importado es dato no fiable: CSV con neutralización de fórmulas, ZIP con lista blanca y límites, documento validado y migrado antes de aplicarse.
- Fotos reconvertidas en el navegador y nombres validados.
- Informe y lista de prueba en iPhone: [seguridad-y-pruebas-moviles.md](seguridad-y-pruebas-moviles.md). No se afirma conformidad con ENS ni ISO 27001.

## Pruebas

| Capa | Herramienta | Comando |
|---|---|---|
| Datos, lógica e interfaz | Vitest (+ `fake-indexeddb`) | `npm test` (`-- --coverage`) |
| E2E móvil (iPhone táctil, claro/oscuro, sin conexión, CSP) | Playwright con Edge/Chrome instalado | `npm run build` y `npm run e2e` |

Umbral del proyecto: cobertura ≥ 70 % (actual 92 %). Las pruebas `test/*.test.js` y `test/electron/` son de la versión de escritorio y se retiran con ella.

## Publicación

`.github/workflows/pages.yml`: instalar, tests, `npm audit --omit=dev`, `ng build --base-href ./` y despliegue con `deploy-pages` (solo en `main`). La versión sale de `package.json` y `npm run version:sync` la copia a `src/app/version.ts`. Instalación en el iPhone: [instalar-iphone.md](instalar-iphone.md).
