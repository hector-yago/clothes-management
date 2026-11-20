-- Esquema inicial (docs/modelo-datos.md). Catálogos: active/sort; nunca se borran si están en uso.
CREATE TABLE garment_type (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('TOP','BOTTOM','FOOTWEAR','UNDERWEAR','OUTERWEAR','ACCESSORY','OTHER')),
  size_system TEXT NOT NULL CHECK (size_system IN ('LETTER','NUMERIC_EU','SHOE_EU','ONE')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE garment_subtype (
  id INTEGER PRIMARY KEY,
  type_id INTEGER NOT NULL REFERENCES garment_type(id),
  name TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  sort INTEGER NOT NULL DEFAULT 0,
  UNIQUE (type_id, name)
);

CREATE TABLE color (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  hex TEXT NOT NULL CHECK (hex GLOB '#[0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F]'),
  family TEXT CHECK (family IN ('NEUTRAL','WARM','COOL','EARTH')),
  is_pattern INTEGER NOT NULL DEFAULT 0 CHECK (is_pattern IN (0,1)),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE size (
  id INTEGER PRIMARY KEY,
  size_system TEXT NOT NULL CHECK (size_system IN ('LETTER','NUMERIC_EU','SHOE_EU','ONE')),
  name TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  sort INTEGER NOT NULL DEFAULT 0,
  UNIQUE (size_system, name)
);

-- rank: mayor = peor estado. usable=0 no cuenta para objetivos de compra.
CREATE TABLE condition (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  rank INTEGER NOT NULL,
  usable INTEGER NOT NULL DEFAULT 1 CHECK (usable IN (0,1)),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);

CREATE TABLE disposal_reason (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE season (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  sort INTEGER NOT NULL DEFAULT 0
);

-- rank: mayor = más formal.
CREATE TABLE formality (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  rank INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);

CREATE TABLE garment (
  id INTEGER PRIMARY KEY,
  type_id INTEGER NOT NULL REFERENCES garment_type(id),
  subtype_id INTEGER REFERENCES garment_subtype(id),
  primary_color_id INTEGER NOT NULL REFERENCES color(id),
  secondary_color_id INTEGER REFERENCES color(id),
  size_id INTEGER REFERENCES size(id),
  condition_id INTEGER NOT NULL REFERENCES condition(id),
  formality_id INTEGER REFERENCES formality(id),
  acquired_on TEXT,
  photo_path TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','DISCARDED')),
  discarded_on TEXT,
  disposal_reason_id INTEGER REFERENCES disposal_reason(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (status = 'ACTIVE' OR discarded_on IS NOT NULL)
);
CREATE INDEX ix_garment_status_type ON garment(status, type_id);
CREATE INDEX ix_garment_condition ON garment(condition_id);

CREATE TABLE garment_season (
  garment_id INTEGER NOT NULL REFERENCES garment(id) ON DELETE CASCADE,
  season_id INTEGER NOT NULL REFERENCES season(id),
  PRIMARY KEY (garment_id, season_id)
);

CREATE TABLE review (
  id INTEGER PRIMARY KEY,
  garment_id INTEGER NOT NULL REFERENCES garment(id) ON DELETE CASCADE,
  reviewed_on TEXT NOT NULL,
  condition_id INTEGER NOT NULL REFERENCES condition(id),
  notes TEXT
);
CREATE INDEX ix_review_garment ON review(garment_id, reviewed_on);

CREATE TABLE target (
  id INTEGER PRIMARY KEY,
  type_id INTEGER NOT NULL REFERENCES garment_type(id),
  subtype_id INTEGER REFERENCES garment_subtype(id),
  desired_qty INTEGER NOT NULL CHECK (desired_qty >= 0)
);
CREATE UNIQUE INDEX ux_target ON target(type_id, COALESCE(subtype_id, 0));

CREATE TABLE outfit (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE outfit_item (
  outfit_id INTEGER NOT NULL REFERENCES outfit(id) ON DELETE CASCADE,
  garment_id INTEGER NOT NULL REFERENCES garment(id),
  PRIMARY KEY (outfit_id, garment_id)
);
