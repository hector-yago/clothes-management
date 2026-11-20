# Modelo de datos (SQLite)

```mermaid
erDiagram
  garment_type ||--o{ garment_subtype : tiene
  garment_type ||--o{ garment : clasifica
  garment_subtype ||--o{ garment : detalla
  color ||--o{ garment : "principal/secundario"
  size ||--o{ garment : talla
  condition ||--o{ garment : estado
  condition ||--o{ review : estado
  formality ||--o{ garment : formalidad
  disposal_reason ||--o{ garment : motivo_baja
  garment ||--o{ review : revisiones
  garment }o--o{ season : garment_season
  garment_type ||--o{ target : objetivo
  outfit ||--o{ outfit_item : contiene
  garment ||--o{ outfit_item : usa
```

| Tabla | Columnas clave |
|---|---|
| `garment_type` | id, name, category (TOP/BOTTOM/FOOTWEAR/UNDERWEAR/OUTERWEAR/ACCESSORY/OTHER), size_system (LETTER/NUMERIC_EU/SHOE_EU/ONE), active, sort |
| `garment_subtype` | id, type_id, name, active, sort |
| `color` | id, name, hex, family (NEUTRAL/WARM/COOL/EARTH), is_pattern, active, sort |
| `size` | id, size_system, name, active, sort |
| `condition` | id, name, rank (mayor = peor), usable, active |
| `disposal_reason` | id, name, active, sort |
| `season` | id, name, active, sort |
| `formality` | id, name, rank (mayor = más formal), active |
| `garment` | id, type_id, subtype_id?, primary_color_id, secondary_color_id?, size_id?, condition_id, formality_id?, acquired_on, photo_path?, notes, status (ACTIVE/DISCARDED), discarded_on?, disposal_reason_id?, created_at, updated_at |
| `garment_season` | garment_id, season_id |
| `review` | id, garment_id, reviewed_on, condition_id, notes |
| `target` | id, type_id, subtype_id?, desired_qty; único (type_id, subtype_id) |
| `outfit`, `outfit_item` | conjuntos guardados |
| `app_meta` | key, value (schema_version) |

Migraciones: `electron/migrations/NNN-nombre.sql` (001 esquema, 002 semilla); versión en `app_meta.schema_version`. Todo cambio de esquema es una migración nueva.

Reglas de catálogos: nombre único; un valor en uso solo se desactiva (no se borra); no se cambia el sistema de tallas de un tipo o talla con prendas.

Reglas: al insertar `review`, `garment.condition_id` = la de la revisión más reciente. `status=DISCARDED` exige `discarded_on`. Índices: `garment(status,type_id)`, `garment(condition_id)`, `review(garment_id,reviewed_on)`.

Datos semilla (editables): tipos (camiseta, camisa, jersey, vaquero, pantalón, calcetines, ropa interior, chaqueta, zapatos, zapatillas…), subtipos habituales, colores básicos + «a rayas»/«estampado», estados (Nuevo, Bueno, Usado, Desgastado, Malo[usable=0]), motivos de baja, temporadas, formalidad (Deportiva, Casual, Smart, Formal).
