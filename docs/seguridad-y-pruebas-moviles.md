# Seguridad y pruebas — PWA móvil (v0.1.1, 2026-12-09)

Contexto personal, un solo usuario; sin backend, sin red de datos y sin telemetría. No se afirma conformidad ENS/ISO 27001 (no aplican a este contexto).

## Qué se ha ejecutado
| Comprobación | Resultado |
|---|---|
| Tests unitarios (Vitest) | 213 en verde; cobertura 92,3 % sentencias / 87,1 % ramas (umbral 70 %) |
| E2E headless (`npm run e2e`, Edge, iPhone 14 táctil, claro y oscuro) | 26/26: alta, baja y reactivación de prenda; 5 pestañas sin desborde horizontal a 390 px; controles ≥ 44 px en Armario; funciona sin conexión tras la primera carga; sin avisos de CSP ni errores de página |
| `npm audit --omit=dev` (dependencias que se publican) | 0 vulnerabilidades |
| `npm audit` completo | 12 (1 alta, 11 moderadas), todas en la cadena de desarrollo de `electron-builder`; no entran en la app publicada. Salen con la retirada de Electron (T14). Sin supresiones. |
| Búsqueda de `innerHTML`, `eval`, `bypassSecurity*`, `document.write` en `src/` | sin coincidencias |

## Revisión de seguridad
- **Datos solo en el dispositivo**: IndexedDB; `connect-src 'self'`, sin llamadas de red de la app. Sin secretos en el repositorio.
- **CSP por `<meta>`**: `default-src 'self'; script-src 'self'` (sin `unsafe-eval` ni scripts en línea), `img-src 'self' data: blob:`, `manifest-src`/`worker-src 'self'`, `object-src 'none'`, `form-action 'none'`. `style-src` conserva `'unsafe-inline'` por los estilos de componente de Angular (riesgo bajo: sin scripts en línea).
- **Importación = dato no fiable**: ZIP con límites (50 000 entradas, 100 MB por entrada, 1 GB total), validación de nombres, tamaños y CRC, lista blanca de entradas; el documento importado se valida y migra antes de aplicarse; se guarda copia previa y se vuelve atrás si falla.
- **CSV a prueba de fórmulas** (`;` + BOM).
- **Fotos**: solo JPG/PNG ≤ 25 MB, reducidas a 1600 px y reconvertidas en el navegador (se pierde el contenido activo y el EXIF).
- **Service worker**: solo cachea ficheros propios; la versión nueva se descarga en segundo plano y se aplica al pulsar «Actualizar».

Pendientes graves: ninguno. Límites conocidos: no se ha probado en un iPhone real (ver lista) ni se ha medido el contraste con herramienta; la CSP no cubre cabeceras HTTP (GitHub Pages no permite fijarlas), por lo que `frame-ancestors` no se puede aplicar.

## Prueba manual en iPhone real (antes de cada release que toque manifest, service worker o almacenamiento)
1. Safari → abrir la URL → Compartir → Añadir a pantalla de inicio; abrir desde el icono (sin barra de Safari, icono correcto, barra de estado legible en claro y oscuro).
2. Zona segura: la barra inferior no queda tapada por el indicador de inicio; en horizontal los bordes respetan la muesca.
3. Modo avión tras la primera carga: la app abre y funciona.
4. Alta de prenda con foto desde la cámara y desde la fototeca; la miniatura aparece en el Armario.
5. Teclados: búsqueda (tecla «Buscar»), números en Objetivos, notas; sin zoom automático al enfocar un campo.
6. Filtros en hoja inferior (Armario y Estadísticas): se abren, se cierran tocando fuera y «Ver N prendas» cuadra.
7. Ajustes: «Protegido» tras unos usos; crear copia ZIP y compartirla a Archivos; restaurarla en una instalación limpia.
8. Lista de compra: Copiar y Compartir.
9. Cambiar el tema del sistema y comprobar claro/oscuro/sistema en Ajustes.
10. Publicar una versión nueva y comprobar el aviso «Hay una versión nueva · Actualizar».
