# clothes-management

Gestión de ropa y calzado personal. PWA Angular para iPhone (IndexedDB, sin nube ni servidor). La versión de escritorio Electron 0.1 sigue en `electron/` solo hasta migrar los datos. Versión actual: ver `package.json` / `CHANGELOG.md`.

## Qué hace
Inventario de prendas con foto, revisiones y baja; objetivos de cantidad y lista de compra; estadísticas filtrables; asesor de combinaciones por reglas; administración de desplegables; copia de seguridad ZIP y CSV; tema claro/oscuro; funciona sin conexión.

## Comandos
| Comando | Qué hace |
|---|---|
| `npm start` | Servidor de desarrollo (el service worker solo funciona en el build de producción) |
| `npm test` · `npm test -- --coverage` | Tests y cobertura (Vitest) |
| `npm run build` | Build de producción en `dist/clothes-management/browser` (base relativa) |
| `npm run e2e` | E2E móvil con Edge/Chrome (requiere `npm run build` antes) |
| `npm run version:sync` | Copia la versión de `package.json` a `src/app/version.ts` |

Los datos viven en el dispositivo (IndexedDB). Instalación en iPhone: [docs/instalar-iphone.md](docs/instalar-iphone.md).

## Documentación (`docs/`)
- [manual-usuario.md](docs/manual-usuario.md): uso de la aplicación.
- [arquitectura.md](docs/arquitectura.md): módulos, datos, seguridad, pruebas y publicación.
- [instalar-iphone.md](docs/instalar-iphone.md) · [seguridad-y-pruebas-moviles.md](docs/seguridad-y-pruebas-moviles.md).
- [modelo-datos.md](docs/modelo-datos.md) · [asesor-reglas.md](docs/asesor-reglas.md) · [adr/](docs/adr/).
- `mock/index.html`: maqueta de diseño inicial (orientativa; la aplicación manda).

## Cambiar la versión
Editar `version` en `package.json`, ejecutar `npm run version:sync` y añadir la entrada en `CHANGELOG.md`.
