# Asesor de combinaciones: reglas

Motor local sin IA (`src/app/advisor/rules.ts`). Parte de **85 puntos**, suma bonificaciones por armonía y resta por cada problema; el resultado se limita a 0–100. Cada regla deja su motivo en castellano. Los pesos están en la constante `WEIGHTS` (no son editables desde la aplicación).

**Veredicto:** Pega ≥ 80 · Mejorable ≥ 55 · No pega < 55.

| Regla | Efecto |
|---|---|
| Falta parte superior / parte inferior / calzado | −25 / −25 / −15 |
| Dos partes inferiores / dos calzados | −30 / −30 |
| Tres o más partes superiores / dos abrigos | −15 / −15 |
| Todo neutro (o un solo color con presencia sobre base neutra), con menos de 2 estampados | +5 |
| Pareja de colores análogos, similares o complementarios | +4 por pareja, tope +10 |
| Rojo con verde (ambos cromáticos) | −18 |
| Naranja con rosa | −12 |
| Dos colores intensos (saturación > 55 %) sin relación | −8 |
| Más de 3 colores de familias de tono distintas | −15 |
| Dos o más prendas con estampado o rayas | −20 |
| Diferencia de formalidad de 2 / 3 o más niveles | −15 / −30 |
| Sin temporada en común (ignora las prendas sin temporadas o de «Todo el año») | −15 |
| Cada prenda en mal estado (estado no utilizable) | −10 |

**Qué es «neutro»:** colores de familia Neutro, o con saturación < 18 %, o muy oscuros (L < 12 %) o muy claros (L > 92 %). Un estampado cuenta como estampado y, si tiene color secundario real, se usa ese color para la armonía.

**Sugerencias («¿qué le pega?»):** para cada categoría que aún no tiene el conjunto, las 3 prendas activas y utilizables que mejor puntúan junto a lo ya elegido. No se aplican las reglas de estructura (serían iguales para todas). La ropa interior no entra en conjuntos.

**Límites conocidos:** no considera tejidos, cortes, ocasión concreta ni gustos personales; el color se juzga por el tono guardado en el catálogo de colores (editable en Administración).
