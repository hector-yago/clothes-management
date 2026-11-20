'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

// ---------- Utilidades ----------
function tx(db, fn) {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

function getMeta(db, key) {
  const r = db.prepare('SELECT value FROM app_meta WHERE key = ?').get(key);
  return r ? r.value : null;
}

function setMeta(db, key, value) {
  db.prepare(
    'INSERT INTO app_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
  ).run(key, String(value));
}

// ---------- Migraciones numeradas (NNN-nombre.sql) ----------
function migrationFiles() {
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => /^\d{3}-.+\.sql$/.test(f))
    .sort();
}

/** Versión de esquema más alta que conoce esta aplicación. */
function latestSchemaVersion() {
  const files = migrationFiles();
  return files.length ? Number(files[files.length - 1].slice(0, 3)) : 0;
}

function migrate(db) {
  const files = migrationFiles();
  const latest = latestSchemaVersion();
  const current = Number(getMeta(db, 'schema_version') || 0);
  if (current > latest) {
    throw new Error('La base de datos es de una versión más reciente que la aplicación');
  }
  for (const f of files) {
    const n = Number(f.slice(0, 3));
    if (n <= current) continue;
    tx(db, () => {
      db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, f), 'utf8'));
      setMeta(db, 'schema_version', n);
    });
  }
}

function open(file) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON;');
  if (file !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  db.exec('CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT)');
  migrate(db);
  return db;
}

// ---------- Catálogos (desplegables) administrables ----------
const CATEGORIES = ['TOP', 'BOTTOM', 'FOOTWEAR', 'UNDERWEAR', 'OUTERWEAR', 'ACCESSORY', 'OTHER'];
const SIZE_SYSTEMS = ['LETTER', 'NUMERIC_EU', 'SHOE_EU', 'ONE'];
const FAMILIES = ['NEUTRAL', 'WARM', 'COOL', 'EARTH'];

const snake = (k) => k.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());
const field = (key, kind, label, opts = {}) => ({ key, col: snake(key), kind, label, ...opts });
const NAME = field('name', 'text', 'Nombre', { required: true });
const SORT = field('sort', 'int', 'Orden');

const GARMENTS_OF = (col) => `(SELECT COUNT(*) FROM garment g WHERE g.${col} = t.id)`;

/**
 * Definición de cada catálogo. `usage` (SQL con alias t) cuenta los elementos que lo usan;
 * un valor en uso solo puede desactivarse, no borrarse. `lock` impide cambiar campos si hay prendas.
 */
const CATALOGS = {
  types: {
    table: 'garment_type',
    order: 't.sort, t.name',
    fields: [
      NAME,
      field('category', 'enum', 'Categoría', { required: true, values: CATEGORIES }),
      field('sizeSystem', 'enum', 'Sistema de tallas', { required: true, values: SIZE_SYSTEMS }),
      SORT,
    ],
    usage: `${GARMENTS_OF('type_id')} + (SELECT COUNT(*) FROM garment_subtype s WHERE s.type_id = t.id)
      + (SELECT COUNT(*) FROM target x WHERE x.type_id = t.id)`,
    lock: { fields: ['sizeSystem'], usage: GARMENTS_OF('type_id') },
  },
  subtypes: {
    table: 'garment_subtype',
    order: 't.type_id, t.sort, t.name',
    fields: [
      field('typeId', 'ref', 'Tipo', { required: true, refTable: 'garment_type' }),
      NAME,
      SORT,
    ],
    usage: `${GARMENTS_OF('subtype_id')} + (SELECT COUNT(*) FROM target x WHERE x.subtype_id = t.id)`,
    lock: { fields: ['typeId'], usage: GARMENTS_OF('subtype_id') },
  },
  colors: {
    table: 'color',
    order: 't.sort, t.name',
    fields: [
      NAME,
      field('hex', 'color', 'Color', { required: true }),
      field('family', 'enum', 'Familia', { values: FAMILIES }),
      field('isPattern', 'bool', 'Es patrón'),
      SORT,
    ],
    usage: `(SELECT COUNT(*) FROM garment g WHERE g.primary_color_id = t.id OR g.secondary_color_id = t.id)`,
  },
  sizes: {
    table: 'size',
    order: 't.size_system, t.sort, t.name',
    fields: [
      field('sizeSystem', 'enum', 'Sistema de tallas', { required: true, values: SIZE_SYSTEMS }),
      NAME,
      SORT,
    ],
    usage: GARMENTS_OF('size_id'),
    lock: { fields: ['sizeSystem'], usage: GARMENTS_OF('size_id') },
  },
  conditions: {
    table: 'condition',
    order: 't.rank',
    fields: [
      NAME,
      field('rank', 'int', 'Gravedad (mayor = peor)', { required: true }),
      field('usable', 'bool', 'Utilizable'),
    ],
    usage: `${GARMENTS_OF('condition_id')} + (SELECT COUNT(*) FROM review r WHERE r.condition_id = t.id)`,
  },
  disposalReasons: {
    table: 'disposal_reason',
    order: 't.sort, t.name',
    fields: [NAME, SORT],
    usage: GARMENTS_OF('disposal_reason_id'),
  },
  seasons: {
    table: 'season',
    order: 't.sort, t.name',
    fields: [NAME, SORT],
    usage: '(SELECT COUNT(*) FROM garment_season gs WHERE gs.season_id = t.id)',
  },
  formalities: {
    table: 'formality',
    order: 't.rank',
    fields: [NAME, field('rank', 'int', 'Formalidad (mayor = más formal)', { required: true })],
    usage: GARMENTS_OF('formality_id'),
  },
};

function spec(key) {
  if (!Object.hasOwn(CATALOGS, key)) throw new Error('Catálogo no válido');
  return CATALOGS[key];
}

function toRow(s, r) {
  const row = { id: r.id, active: !!r.active, inUse: r.in_use };
  for (const f of s.fields) {
    const v = r[f.col];
    row[f.key] = f.kind === 'bool' ? !!v : v;
  }
  return row;
}

function listCatalog(db, key) {
  const s = spec(key);
  return db
    .prepare(`SELECT t.*, (${s.usage}) AS in_use FROM ${s.table} t ORDER BY ${s.order}`)
    .all()
    .map((r) => toRow(s, r));
}

/** Valida y normaliza el valor de un campo; devuelve el valor SQL. */
function cleanValue(db, f, raw) {
  const empty = raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '');
  if (empty) {
    if (f.required) throw new Error(`Falta «${f.label}»`);
    return f.kind === 'bool' ? 0 : null;
  }
  switch (f.kind) {
    case 'text': {
      const v = String(raw).trim();
      if (v.length > 60) throw new Error(`«${f.label}» no puede superar 60 caracteres`);
      return v;
    }
    case 'int': {
      const n = Number(raw);
      if (!Number.isInteger(n) || n < -9999 || n > 9999) throw new Error(`«${f.label}» debe ser un número entero`);
      return n;
    }
    case 'bool':
      return raw ? 1 : 0;
    case 'enum':
      if (!f.values.includes(raw)) throw new Error(`Valor no válido en «${f.label}»`);
      return raw;
    case 'color':
      if (!/^#[0-9a-fA-F]{6}$/.test(String(raw))) throw new Error(`«${f.label}» debe tener formato #rrggbb`);
      return String(raw).toLowerCase();
    case 'ref': {
      const n = Number(raw);
      if (!Number.isInteger(n) || !db.prepare(`SELECT 1 FROM ${f.refTable} WHERE id = ?`).get(n)) {
        throw new Error(`«${f.label}» no existe`);
      }
      return n;
    }
    default:
      throw new Error('Tipo de campo no soportado');
  }
}

function uniqueAware(fn) {
  try {
    return fn();
  } catch (e) {
    if (/UNIQUE constraint failed/.test(String(e.message))) {
      throw new Error('Ya existe un elemento con ese nombre');
    }
    throw e;
  }
}

function saveCatalogItem(db, key, input) {
  const s = spec(key);
  if (!input || typeof input !== 'object') throw new Error('Datos no válidos');
  const values = {};
  for (const f of s.fields) values[f.col] = cleanValue(db, f, input[f.key]);
  const active = input.active === undefined ? 1 : input.active ? 1 : 0;
  const isNew = input.id === undefined || input.id === null;

  return tx(db, () =>
    uniqueAware(() => {
      if (isNew) {
        if (s.fields.some((f) => f.key === 'sort') && values.sort === null) {
          values.sort = db.prepare(`SELECT COALESCE(MAX(sort), 0) + 1 AS n FROM ${s.table}`).get().n;
        }
        const cols = [...Object.keys(values), 'active'];
        const r = db
          .prepare(`INSERT INTO ${s.table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`)
          .run(...Object.values(values), active);
        return Number(r.lastInsertRowid);
      }
      const id = Number(input.id);
      const old = db.prepare(`SELECT t.* FROM ${s.table} t WHERE t.id = ?`).get(id);
      if (!old) throw new Error('El elemento ya no existe');
      if (s.lock) {
        const used = db.prepare(`SELECT (${s.lock.usage}) AS n FROM ${s.table} t WHERE t.id = ?`).get(id).n;
        const changed = s.fields.find((f) => s.lock.fields.includes(f.key) && old[f.col] !== values[f.col]);
        if (used > 0 && changed) {
          throw new Error(`No se puede cambiar «${changed.label}» porque hay prendas que lo usan`);
        }
      }
      if (s.fields.some((f) => f.key === 'sort') && values.sort === null) values.sort = old.sort;
      const cols = [...Object.keys(values), 'active'];
      db.prepare(`UPDATE ${s.table} SET ${cols.map((c) => c + ' = ?').join(', ')} WHERE id = ?`).run(
        ...Object.values(values),
        active,
        id,
      );
      return id;
    }),
  );
}

function removeCatalogItem(db, key, id) {
  const s = spec(key);
  const row = db.prepare(`SELECT (${s.usage}) AS n FROM ${s.table} t WHERE t.id = ?`).get(Number(id));
  if (!row) throw new Error('El elemento ya no existe');
  if (row.n > 0) throw new Error('Está en uso: desactívalo en lugar de borrarlo');
  db.prepare(`DELETE FROM ${s.table} WHERE id = ?`).run(Number(id));
}

module.exports = { open, tx, latestSchemaVersion, getMeta, setMeta, listCatalog, saveCatalogItem, removeCatalogItem, CATALOGS };
