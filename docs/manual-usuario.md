# Manual de usuario: Armario

Aplicación para llevar el control de tu ropa y calzado: qué tienes, en qué estado está, qué te falta y qué combina con qué. Se usa desde el iPhone, funciona sin Internet y todo se guarda en el propio dispositivo.

## Primeros pasos
1. Instala la app en la pantalla de inicio (ver [instalar-iphone.md](instalar-iphone.md)).
2. La primera vez ya trae tipos, subtipos, colores, tallas y estados habituales.
3. En **Armario**, pulsa el botón **+** y rellena la ficha. Casi todo son desplegables.

Abajo hay cuatro pestañas: **Armario**, **Objetivos**, **Estadísticas** y **Ajustes** (tema, copias y versión de la app). El tema claro/oscuro/sistema se cambia en **Ajustes**. Cuando hay una versión nueva aparece un aviso con el botón **Actualizar**.

## Armario
Muestra tus prendas en tarjetas con miniatura. Busca arriba y pulsa **Filtros** para abrir la hoja inferior con tipo, color, estado y situación (activas / de baja / todas). Dos avisos con contador:
- **Mal estado**: prendas cuyo estado no es utilizable.
- **Sin revisar > 6 meses**: prendas activas sin revisión (o, si no tienen, sin fecha de adquisición) en ese plazo.

## Ficha de prenda
- **Datos**: tipo, subtipo, color principal (y secundario), talla, estado, formalidad, temporadas, fecha de adquisición y notas. El subtipo y la talla dependen del tipo elegido.
- **Foto**: «Elegir foto…» abre la cámara o la fototeca (JPG/PNG, hasta 25 MB). Se reduce a 1600 px y se guarda dentro de la app, así que puedes borrar la original.
- **Revisiones**: apunta fecha, estado y notas. El estado actual de la prenda es siempre el de su última revisión. Si cambias el estado desde la ficha, se anota una revisión con la fecha de hoy.
- **Dar de baja**: pide fecha y motivo. La prenda no se borra: sale de las listas y estadísticas activas y se puede **reactivar**. Mientras está de baja no se edita.

## Objetivos / Compras
Verás todos los tipos con sus subtipos; toca un tipo para abrirlo o cerrarlo (o usa **Abrir todo** / **Cerrar todo**). Junto a cada subtipo (o tipo sin subtipos) cambia cuántas prendas quieres con **−** y **+**, o toca el número y escríbelo. «Tengo» cuenta solo las prendas activas en estado utilizable. Abajo tienes la **lista de compra** con lo que te falta (Al día / Casi / Faltan), que puedes copiar, compartir o exportar a CSV (se abre en Excel).

## Estadísticas
Los filtros se abren en una hoja inferior: situación, tipo, subtipo, color, estado, talla, temporada y año de adquisición; todo lo de la pantalla se recalcula con ellos. Gráficas por tipo, color principal, estado y año, y una tabla detallada exportable a CSV. **Tablas** muestra los mismos datos sin gráficas.

## Copia de seguridad
Tus datos solo existen en este iPhone: si borras la app o los datos del navegador, se pierden. En **Ajustes**:
- **Crear copia…** guarda datos y fotos en un ZIP y lo comparte a Archivos o iCloud (o lo descarga). La app avisa si pasan más de 14 días sin exportar.
- **Restaurar o importar…** sustituye todo por el contenido de una copia, o importa la exportación hecha en el PC. Antes se guarda automáticamente una copia de lo que tenías (se conservan las 7 últimas).
- **Almacenamiento** indica si el navegador te protege los datos («Protegido») y cuánto espacio usas.

## Dónde están mis datos
En el almacenamiento del navegador de este dispositivo (IndexedDB); nada sale de él. **Ajustes → Almacenamiento** muestra el espacio usado.

## Problemas frecuentes
| Problema | Qué hacer |
|---|---|
| No puedo editar una prenda | Está de baja: pulsa **Reactivar**. |
| «La foto debe ser JPG o PNG» | Convierte la imagen; otros formatos no se admiten. |
| «La copia es de una versión más reciente» | Actualiza Armario (aviso de versión nueva) y vuelve a restaurarla. |
| Ajustes no dice «Protegido» | Instala la app en la pantalla de inicio y haz copias ZIP con frecuencia. |
