# clothes-management

- perfil: web-spa (PWA Angular, iPhone) · estándares: v0.3.0

- Gestión de ropa y calzado personal. Contexto **personal**. Pasa de escritorio Electron (v0.1) a PWA: `docs/adr/0002-armario-pasa-a-pwa.md`. Electron retirado del repo (T14); sigue en el historial de git.

## Decisiones vigentes (origen: conversación inicial 2026-11-10; ADR 0002, 2026-12-09)
- PWA Angular en GitHub Pages; datos solo en el dispositivo (IndexedDB, documento JSON versionado, migraciones numeradas con fixture); sin backend ni red.
- Catálogos (tipos, subtipos, colores, tallas, estados, motivos de baja, temporadas, formalidad) fijos en la app (sin pantalla de administración; los cambia quien mantiene el código, vía `src/app/data/seed.ts` y migración); se desactivan, no se borran si están en uso.
- Una prenda que ya no se tiene se elimina definitivamente (con foto y revisiones, tras confirmar; migración 6 borró las antiguas bajas); no hay «baja». Estado actual = última revisión; cambiarlo desde la ficha registra una revisión de hoy.
- Fotos JPG/PNG ≤ 25 MB, reducidas a 1600 px + miniatura, como Blob; `blob:` en `img-src`.
- Objetivos por tipo (subtipo opcional); «tengo» = activas utilizables; semáforo `WARN_RATIO` (`src/app/targets-utils.ts`); lista de compra copiable/compartible y CSV.
- Estadísticas: filtros en una fila/hoja que escopan KPIs, gráficas y tabla; un solo tono (`--series-1`); vista «Tablas» equivalente; «Por color» cuenta el principal.
- CSV `;` + BOM a prueba de fórmulas; ZIP propio con lista blanca de entradas; restaurar guarda copia previa (últimas 7) y vuelve atrás si falla; importación = dato no fiable.
- CSP por `<meta>` sin `unsafe-eval` ni scripts en línea (`inlineCritical` desactivado); revisarla al añadir recursos.
- Móvil: pestañas inferiores, safe-area, controles ≥ 44 px; tema claro/oscuro/sistema; versión visible; aviso si >14 días sin exportar.
- «Sin revisar» = última revisión anterior a 6 meses (`REVIEW_MONTHS` en `src/app/garment-utils.ts`).
- Cobertura ≥ 70 %. Repo público nuevo con solo código; publicar en Pages tras cada release; entrada en My Tools.
- Plan de la migración: tareas hub 769–782 (T1–T14).
