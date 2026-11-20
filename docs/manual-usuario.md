# Manual de usuario: Armario

Aplicación para llevar el control de tu ropa y calzado: qué tienes, en qué estado está, qué te falta y qué combina con qué. Funciona sin Internet y todo se guarda en tu equipo.

## Primeros pasos
1. Abre `Armario-<versión>-portable.exe` (no necesita instalación).
2. La primera vez ya trae tipos, subtipos, colores, tallas y estados habituales. Puedes cambiarlos en **Administración**.
3. Pulsa **Armario → + Nueva prenda** y rellena la ficha. Casi todo son desplegables.

La versión de la aplicación aparece abajo a la izquierda y en **Ajustes**. El tema claro/oscuro/sistema se cambia en **Ajustes**.

## Armario
Muestra tus prendas con foto. Puedes buscar y filtrar por tipo, color, estado y situación (activas / de baja / todas). Dos avisos con contador:
- **Mal estado**: prendas cuyo estado no es utilizable.
- **Sin revisar > 6 meses**: prendas activas sin revisión (o, si no tienen, sin fecha de adquisición) en ese plazo.

## Ficha de prenda
- **Datos**: tipo, subtipo, color principal (y secundario), talla, estado, formalidad, temporadas, fecha de adquisición y notas. El subtipo y la talla dependen del tipo elegido.
- **Foto**: «Elegir foto…» o arrastra un JPG/PNG a la ventana. Se guarda una copia dentro de la aplicación, así que puedes borrar la original.
- **Revisiones**: apunta fecha, estado y notas. El estado actual de la prenda es siempre el de su última revisión. Si cambias el estado desde la ficha, se anota una revisión con la fecha de hoy.
- **Dar de baja**: pide fecha y motivo. La prenda no se borra: sale de las listas y estadísticas activas y se puede **reactivar**. Mientras está de baja no se edita.
- **¿Qué le pega? →** abre el asesor con esa prenda.

## Objetivos / Compras
Indica cuántas prendas de cada tipo (o subtipo) deberías tener. «Tengo» cuenta solo las prendas activas en estado utilizable; las de mal estado se muestran aparte. Semáforo: **Al día** (tengo ≥ objetivo), **Casi** (≥ 75 %) o **Faltan**. Abajo tienes la **lista de compra**, que puedes copiar o exportar a CSV (se abre en Excel).

## Estadísticas
Filtros por situación, tipo, subtipo, color, estado, talla, temporada y año de adquisición; todo lo de la pantalla se recalcula con ellos. Gráficas por tipo, color principal, estado y año, y una tabla detallada exportable a CSV. **Tablas** muestra los mismos datos sin gráficas.

## Asesor
Elige entre 2 y 5 prendas para ver una puntuación de 0 a 100 con los motivos (colores que chocan o combinan, estampados, formalidad, temporada, piezas que faltan). Con una sola prenda elegida, **¿Qué le pega?** propone lo mejor de tu armario para completar el conjunto. Reglas detalladas en [asesor-reglas.md](asesor-reglas.md). Es una ayuda orientativa: no conoce tus gustos ni la ocasión.

## Administración
Edita los desplegables: tipos, subtipos, colores, tallas, estados, motivos de baja, temporadas y formalidad. Un valor que ya se usa no se puede borrar, solo **desactivar** (deja de ofrecerse pero las prendas que lo tienen lo conservan).

## Copia de seguridad
En **Ajustes → Copia de seguridad**:
- **Crear copia…** guarda datos y fotos en un ZIP. Hazla de vez en cuando y guárdala fuera del equipo.
- **Restaurar copia…** sustituye todo por el contenido de una copia. Antes se guarda automáticamente una copia de lo que tenías en la carpeta `backups` (se conservan las 5 últimas). Sirve también para pasar tu armario a otro ordenador.

## Dónde están mis datos
`%APPDATA%\clothes-management\` (`data.db`, `photos`, `backups`). Se muestra también en **Ajustes → Acerca de**.

## Problemas frecuentes
| Problema | Qué hacer |
|---|---|
| «No se puede borrar: está en uso» | Desactívalo en Administración, o cambia las prendas que lo usan. |
| No puedo editar una prenda | Está de baja: pulsa **Reactivar**. |
| «La foto debe ser JPG o PNG» | Convierte la imagen; otros formatos no se admiten. |
| «La copia es de una versión más reciente» | Usa una versión más nueva de Armario para restaurarla. |
| Windows avisa al abrir el .exe | El ejecutable no está firmado digitalmente; es normal en aplicaciones personales. |
