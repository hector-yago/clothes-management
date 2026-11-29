# clothes-management

- perfil: escritorio-electron · estándares: v0.2.0

- Gestión de ropa y calzado personal (v1). Proyecto **nuevo**, contexto **personal**.

## Decisiones (origen: conversación inicial, 2026-11-10)
- Solo Windows, app local, sin nube. Angular + Electron; SQLite en `%APPDATA%/clothes-management`. Misma estructura que `coin-album`.
- Fotos: copia a `photos/` en la carpeta de datos + miniatura; en BD solo ruta relativa.
- Todos los valores (tipos, subtipos, colores, tallas, estados, motivos de baja, temporadas, formalidad) son desplegables administrables; se desactivan, no se borran si están en uso.
- Baja = `status=DISCARDED` con fecha y motivo; reversible. Estado actual de la prenda = el de su última revisión.
- Objetivos por tipo (subtipo opcional); faltan = objetivo − prendas activas con estado `usable`.
- Asesor de combinaciones v1: reglas de color/patrón/formalidad/temporada, sin IA, con motivos.
- Fotos solo JPG/PNG (≤ 25 MB); el renderer nunca recibe rutas del disco: pide fotos por IPC como data URL y el arrastrar-y-soltar se resuelve en el preload.
- Cambiar el estado desde la ficha de una prenda registra una revisión con fecha de hoy (estado actual = última revisión). Prenda de baja: solo lectura hasta reactivarla.
- Objetivos: «tengo» = activas con estado utilizable; objetivo de tipo cuenta todo el tipo, de subtipo solo ese subtipo (pueden coexistir). Semáforo: al día (tengo ≥ objetivo), casi (≥ 75 %), faltan (< 75 %) — `WARN_RATIO` en `src/app/targets-utils.ts`. Lista de compra = lo que falta; se copia o exporta a CSV (`;`, UTF-8 con BOM, celdas a prueba de fórmulas).
- Estadísticas: filtros en una fila (situación, tipo, subtipo, color, estado, talla, temporada, año) que escopan KPIs, gráficas y tabla. Un solo tono (`--series-1`, validado con la skill dataviz en ambos temas); el color real de la prenda solo identifica junto al nombre, nunca pinta la barra. «Por color» cuenta el color principal (el secundario solo interviene al filtrar). Vista «Tablas» equivalente a las gráficas. Exportación CSV por IPC genérico `csv:save` (`electron/csv.js`: valida, neutraliza fórmulas, `;` + BOM).
- Asesor: reglas explicables y pesos en `WEIGHTS` (`src/app/advisor/rules.ts`, documentadas en `docs/asesor-reglas.md`); cualquier regla nueva lleva su test y su motivo en castellano. Sin IA ni servicios externos. La ropa interior no entra en conjuntos; las sugerencias solo usan prendas activas y utilizables.
- Copia de seguridad: ZIP propio (`electron/zip.js`, sin dependencias) con `data.db` (VACUUM INTO), `photos/*` e info; lectura estricta con lista blanca de entradas. Restaurar guarda antes una copia automática (`backups/`, 5 últimas) y vuelve atrás si falla. Datos en `%APPDATA%\clothes-management` (fijado con `app.setPath`).
- Seguridad de la página: CSP sin `unsafe-eval` ni scripts en línea; por eso `inlineCritical` está desactivado en `angular.json`. Cualquier cambio que añada scripts en línea o recursos externos debe revisar la CSP.
- Empaquetado: portable por defecto (`npm run dist`, como coin-album); instalador NSIS con `npm run dist:setup`. Sin firma de código. Icono propio en `build/icon.png` (`win.icon`, desde 0.1.1).
- «Sin revisar» = última revisión (o adquisición, o alta) anterior a 6 meses (`REVIEW_MONTHS` en `src/app/garment-utils.ts`).
- Tema claro/oscuro/sistema; versión de la app visible (pie y Acerca de).
- Código en inglés, UI y docs en castellano. Cobertura ≥ 70 %.
- Diseño: `docs/adr/0001-stack-y-modelo.md`, `docs/modelo-datos.md`, mock `docs/mock/index.html` (pendiente de aprobación antes de programar).
- Plan: `C:\Users\Héctor\.claude\plans\quiero-realizar-una-aplicaci-n-cozy-dolphin.md`.
