# Arquitectura

App de escritorio Windows, local y sin nube: **Angular** (interfaz) dentro de **Electron**, datos en **SQLite** (`node:sqlite`, incluido en Electron; sin dependencias nativas). Decisiones de fondo en [ADR 0001](adr/0001-stack-y-modelo.md); modelo en [modelo-datos.md](modelo-datos.md); reglas del asesor en [asesor-reglas.md](asesor-reglas.md).

## Procesos y módulos

```
Renderer (Angular, sandbox)  ──window.api──►  preload.js  ──IPC──►  main.js ──► electron/*.js ──► SQLite + disco
```

| Módulo | Responsabilidad |
|---|---|
| `electron/main.js` | Ventana, IPC, diálogos, tema; abre la BD y fija la carpeta de datos |
| `electron/preload.js` | Único puente: expone `window.api` (contextIsolation); resuelve el arrastrar-y-soltar de fotos |
| `electron/db.js` | Conexión, migraciones numeradas, catálogos administrables |
| `electron/garments.js` | Prendas, revisiones, baja/reactivación, foto |
| `electron/targets.js` | Objetivos y lista de compra |
| `electron/photos.js` | Copia de fotos, miniaturas, lectura como data URL |
| `electron/csv.js` | CSV seguro (`;`, BOM, a prueba de fórmulas) y validación de tablas |
| `electron/zip.js` · `backup.js` | ZIP propio y estricto; copia y restauración |
| `src/app/advisor/rules.ts` | Motor de reglas del asesor (puro, sin Angular) |
| `src/app/*-utils.ts` | Lógica pura de revisiones, objetivos y estadísticas |
| `src/app/pages/*` | Pantallas (Armario, Ficha, Estadísticas, Objetivos, Asesor, Administración, Ajustes) |

El renderer nunca toca el disco ni la BD: todo pasa por IPC, y cada manejador valida sus entradas (tipos, rangos, ids existentes, valores activos).

## Canales IPC

| Canal | Qué hace |
|---|---|
| `about`, `settings:get`, `settings:set` | Versión, esquema, carpeta de datos, última copia; tema |
| `catalog:list/save/remove` | Desplegables administrables (8 catálogos) |
| `garment:list/get/save/discard/reactivate` | Prendas y baja |
| `review:add/remove` | Revisiones (el estado actual es el de la última) |
| `garment:setPhoto/removePhoto`, `photo:pick/preview/get` | Fotos |
| `target:list/add/setQty/remove/exportCsv` | Objetivos y lista de compra |
| `csv:save` | Exportar una tabla a CSV (diálogo de guardado) |
| `backup:create/restore` | Copia de seguridad y restauración |

## Datos en disco

`%APPDATA%\clothes-management\`: `data.db` (+ `-wal`/`-shm`), `photos/` (original + miniatura `-t.jpg`, nombres UUID) y `backups/` (copias automáticas previas a restaurar, las 5 últimas). La variable `CLOTHES_DB` apunta a otra BD (pruebas).

## Copia y restauración

ZIP con `data.db` (instantánea coherente con `VACUUM INTO`), `photos/*` y `backup-info.json`. Restaurar: valida el ZIP (nombres en lista blanca, tamaños, CRC) → comprueba la BD (integridad, tablas, versión de esquema ≤ la de la app) → guarda una copia automática de lo actual → intercambia ficheros → reabre. Si falla tras cerrar la BD, devuelve los datos originales.

## Seguridad aplicada

- Renderer con `contextIsolation`, `sandbox` y sin `nodeIntegration`; navegación externa bloqueada.
- CSP en la página: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:` (sin `unsafe-eval` ni scripts en línea; por eso `inlineCritical` está desactivado en el build).
- El renderer no recibe rutas del disco; las fotos viajan como data URL y sus nombres se validan contra recorrido de rutas.
- Datos externos tratados como no fiables: CSV con neutralización de fórmulas, ZIP con lista blanca de entradas, nombres de fichero saneados.
- Sin red: la aplicación no hace ninguna petición saliente.

No se ha realizado una evaluación de seguridad formal (ver `skill security-assessment`); no se afirma conformidad con ENS ni ISO 27001.

## Pruebas

| Capa | Herramienta | Comando |
|---|---|---|
| Datos (BD, reglas, CSV, ZIP, copia) | `node:test` | `npm run test:data` |
| Fotos (necesita `nativeImage`) | Electron | `npm run test:electron` |
| Interfaz y lógica Angular | Vitest | `npm test` |

Umbral del proyecto: cobertura ≥ 70 %. Además se ha probado de extremo a extremo la aplicación real manejándola por el protocolo de depuración de Electron (alta, fotos, revisiones, baja, objetivos, estadísticas, asesor, tema, CSP).

## Empaquetado

`npm run dist` genera `release/Armario-<versión>-portable.exe` (un solo ejecutable, sin instalación); `npm run dist:setup`, un instalador NSIS. La versión sale de `package.json`.
