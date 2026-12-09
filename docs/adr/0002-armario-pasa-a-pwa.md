# ADR 0002 — Armario pasa a PWA para iPhone

- Estado: aceptado (2026-12-09). Sustituye las decisiones 1–3 del [ADR 0001](0001-stack-y-modelo.md) (Electron, SQLite, fotos en disco); mantiene 4–6 (catálogos, baja lógica, asesor por reglas).
- Contexto: personal, un único usuario; se quiere usar la app desde el iPhone, sin App Store ni nube propia. Origen: plan 712 del hub.

## Decisión
1. **PWA Angular publicada en GitHub Pages**, instalada desde Safari («Añadir a pantalla de inicio»). Perfil `web-spa`.
2. **Datos en IndexedDB** como un documento JSON versionado (catálogos, prendas, revisiones, objetivos, conjuntos) y las fotos como Blob aparte. Sin backend ni telemetría; los datos viven solo en el dispositivo.
3. **Electron se retira** una vez exportados los datos del PC con un exportador propio (JSON + fotos) que la PWA importa.
4. **Navegación por pestañas inferiores** (Armario, Objetivos, Asesor, Estadísticas, Más), con áreas seguras y controles ≥ 44 px.
5. **Fotos** reducidas a 1600 px de lado largo (respetando EXIF) más miniatura; solo JPG/PNG.
6. **Exportar/importar** ZIP y CSV; **Web Share** con archivo y copiar al portapapeles para compartir; aviso si pasan más de 14 días sin exportar.
7. **Repositorio nuevo** en GitHub con solo código (es público: sin datos ni fotos), workflow `deploy-pages` y entrada en My Tools.
8. **Interfaz en castellano** y límite de **25 MB** por foto, como hasta ahora.

## Alternativas descartadas
- App nativa iOS / Capacitor: exige cuenta de desarrollador o App Store.
- Backend o sincronización en la nube: contradice «sin nube» y añade secretos y mantenimiento.
- Mantener Electron y solo una vista web: dos bases de código y datos separados entre PC y móvil.

## Consecuencias
- `src/app/api.ts` (interfaz `Bridge`) pasa a un `DataService` en el navegador con las mismas firmas; las reglas de `electron/*.js` se portan a TypeScript.
- Safari en pestaña puede purgar datos: se pide `navigator.storage.persist()`, Ajustes muestra espacio y cuota, y hay copias automáticas.
- La CSP pasa a `<meta>` (sin `unsafe-eval` ni scripts en línea; `blob:` en `img-src`).
- Cambios de esquema del documento: siempre migración numerada con fixture y test.
- Documentación (`arquitectura.md`, `modelo-datos.md`, manual) se reescribe al retirar Electron (tarea T14).
