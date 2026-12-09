# Formato de exportación para la PWA

Lo generaba la versión de escritorio Electron 0.1 (retirada del repositorio; está en el historial de git) y lo importa la PWA ([ADR 0002](adr/0002-armario-pasa-a-pwa.md)). Es un ZIP (el mismo escritor estricto que las copias de seguridad) con:

| Entrada | Contenido |
|---|---|
| `export.json` | Documento JSON (UTF-8) descrito abajo |
| `photos/<uuid>.jpg\|png` | Foto original (nombre UUID, en minúsculas) |
| `photos/<uuid>-t.jpg` | Miniatura |

No se admite ninguna otra entrada: el importador debe rechazar nombres fuera de esa lista blanca (el fichero es un dato no fiable).

## `export.json`

```json
{
  "format": "clothes-management-export",
  "formatVersion": 1,
  "app": "clothes-management",
  "appVersion": "0.1.1",
  "schemaVersion": 2,
  "exportedAt": "2026-12-09T10:00:00.000Z",
  "settings": { "theme": "system" },
  "photos": ["<uuid>-t.jpg", "<uuid>.png"],
  "tables": { "garment_type": [ { "id": 1, "name": "Camiseta", "...": "..." } ], "...": [] }
}
```

- `formatVersion`: cambia solo si se rompe el contrato; el importador rechaza versiones que no conoce.
- `tables`: una clave por tabla, siempre presentes (pueden ir vacías), en este orden (el de inserción): `garment_type`, `garment_subtype`, `color`, `size`, `condition`, `disposal_reason`, `season`, `formality`, `garment`, `garment_season`, `review`, `target`, `outfit`, `outfit_item`.
- Cada fila lleva **todas las columnas** de la tabla tal como están en [modelo-datos.md](modelo-datos.md) (`snake_case`, ids numéricos originales, booleanos como 0/1, fechas `AAAA-MM-DD` o `AAAA-MM-DD HH:MM:SS`). Las referencias entre tablas usan esos ids.
- `garment.photo_path` es un nombre de fichero de `photos/` (sin carpeta) o `null`; cada nombre aparece en `photos`.
- `photos`: lista de ficheros incluidos (originales y miniaturas); el test comprueba que existen todos.
- `schemaVersion`: versión del esquema SQLite de origen, solo informativa.

Contrato probado en `test/export.test.js` (columnas = esquema, tablas, fotos, rechazo de ficheros ajenos).
