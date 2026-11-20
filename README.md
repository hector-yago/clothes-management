# clothes-management

Gestión de ropa y calzado personal (Windows, Angular + Electron + SQLite). Sin nube. Versión actual: ver `package.json` / `CHANGELOG.md`.

## Qué hace
Inventario de prendas con foto, revisiones y baja; objetivos de cantidad y lista de compra; estadísticas filtrables; asesor de combinaciones por reglas; administración de desplegables; copia de seguridad y restauración; tema claro/oscuro.

## Comandos
| Comando | Qué hace |
|---|---|
| `npm run app` | Compila y abre la app en Electron |
| `npm run test:all` | Tests de datos (node:test), de fotos (dentro de Electron) y de Angular (Vitest) |
| `npm run test:data -- --experimental-test-coverage` | Cobertura de la capa de datos |
| `npm test -- --coverage` | Cobertura de Angular |
| `npm run dist` | Genera `release/Armario-<versión>-portable.exe` |
| `npm run dist:setup` | Genera un instalador NSIS en `release/` |

Datos y fotos en `%APPDATA%\clothes-management\` (`data.db`, `photos/`, `backups/`); la variable `CLOTHES_DB` apunta a otra BD (pruebas).

## Documentación (`docs/`)
- [manual-usuario.md](docs/manual-usuario.md): uso de la aplicación.
- [arquitectura.md](docs/arquitectura.md): módulos, IPC, seguridad, pruebas y empaquetado.
- [modelo-datos.md](docs/modelo-datos.md) · [asesor-reglas.md](docs/asesor-reglas.md) · [adr/](docs/adr/).
- `mock/index.html`: maqueta de diseño inicial (orientativa; la aplicación manda).

## Cambiar la versión
Editar `version` en `package.json` y añadir la entrada en `CHANGELOG.md`; la aplicación la muestra sola.
