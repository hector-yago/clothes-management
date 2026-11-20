# ADR 0001 — Stack y modelo de datos

- Estado: propuesto (2026-11-10)
- Contexto: app de escritorio Windows, personal, offline, un único usuario.

## Decisión
1. **Angular + Electron + SQLite** (como `coin-album`): reutiliza estructura, tema y empaquetado; gráficos y fotos sencillos en web.
2. **SQLite local** en `%APPDATA%/clothes-management/data.db`, migraciones SQL numeradas (`electron/migrations`), `PRAGMA foreign_keys=ON`.
3. **Fotos en disco** (`photos/` + miniatura); BD con ruta relativa. Copia de seguridad = carpeta completa (zip).
4. **Catálogos administrables** con `active`/`sort`; nunca borrado si hay prendas que los usan.
5. **Baja lógica** de prendas; histórico de revisiones inmutable salvo corrección explícita.
6. **Asesor por reglas** con pesos en configuración; sin servicios externos.

## Alternativas descartadas
- JavaFX: UI y gráficos más costosos. Tauri: añade Rust. BLOB para fotos: BD pesada.

## Consecuencias
- Acceso a BD solo desde el proceso principal de Electron vía `preload` (contextIsolation, sin `nodeIntegration`).
- Cambios de esquema siempre por migración nueva.
