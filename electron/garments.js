'use strict';
const { tx } = require('./db');

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const PHOTO_FILE = /^[0-9a-f-]{36}\.(jpg|jpeg|png)$/;

/** Fecha local de hoy en formato AAAA-MM-DD. */
function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function cleanDate(raw, label, { required = false } = {}) {
  if (raw === undefined || raw === null || raw === '') {
    if (required) throw new Error(`Falta «${label}»`);
    return null;
  }
  const s = String(raw);
  if (!DATE.test(s) || new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) !== s) {
    throw new Error(`«${label}» no es una fecha válida`);
  }
  if (s > today()) throw new Error(`«${label}» no puede ser futura`);
  return s;
}

function cleanText(raw, label, max) {
  if (raw === undefined || raw === null) return null;
  const v = String(raw).trim();
  if (v.length > max) throw new Error(`«${label}» no puede superar ${max} caracteres`);
  return v === '' ? null : v;
}

/** Comprueba que el id existe y, si cambia respecto a `current`, que está activo. */
function ref(db, table, raw, label, { required = false, current = null } = {}) {
  if (raw === undefined || raw === null || raw === '') {
    if (required) throw new Error(`Falta «${label}»`);
    return null;
  }
  const id = Number(raw);
  const row = Number.isInteger(id) ? db.prepare(`SELECT id, active FROM ${table} WHERE id = ?`).get(id) : null;
  if (!row) throw new Error(`«${label}» no existe`);
  if (id !== current && !row.active) throw new Error(`«${label}» está desactivado`);
  return id;
}

const camel = (k) => k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
function camelRow(r) {
  const o = {};
  for (const [k, v] of Object.entries(r)) o[camel(k)] = v;
  o.conditionUsable = !!o.conditionUsable;
  o.primaryColorIsPattern = !!o.primaryColorIsPattern;
  o.secondaryColorIsPattern = o.secondaryColorHex === null ? null : !!o.secondaryColorIsPattern;
  return o;
}

const SELECT = `
  SELECT g.id, g.type_id, g.subtype_id, g.primary_color_id, g.secondary_color_id, g.size_id, g.condition_id,
         g.formality_id, g.acquired_on, g.photo_path, g.notes, g.status, g.discarded_on, g.disposal_reason_id,
         g.created_at, t.name AS type_name, t.category AS type_category, st.name AS subtype_name,
         c1.name AS primary_color_name, c1.hex AS primary_color_hex, c1.family AS primary_color_family, c1.is_pattern AS primary_color_is_pattern,
         c2.name AS secondary_color_name, c2.hex AS secondary_color_hex, c2.family AS secondary_color_family, c2.is_pattern AS secondary_color_is_pattern,
         s.name AS size_name, cd.name AS condition_name, cd.usable AS condition_usable, cd.rank AS condition_rank,
         f.name AS formality_name, f.rank AS formality_rank, dr.name AS disposal_reason_name,
         (SELECT MAX(reviewed_on) FROM review r WHERE r.garment_id = g.id) AS last_review_on
  FROM garment g
  JOIN garment_type t ON t.id = g.type_id
  LEFT JOIN garment_subtype st ON st.id = g.subtype_id
  JOIN color c1 ON c1.id = g.primary_color_id
  LEFT JOIN color c2 ON c2.id = g.secondary_color_id
  LEFT JOIN size s ON s.id = g.size_id
  JOIN condition cd ON cd.id = g.condition_id
  LEFT JOIN formality f ON f.id = g.formality_id
  LEFT JOIN disposal_reason dr ON dr.id = g.disposal_reason_id`;

function seasonMap(db) {
  const map = new Map();
  for (const r of db.prepare('SELECT garment_id, season_id FROM garment_season ORDER BY season_id').all()) {
    if (!map.has(r.garment_id)) map.set(r.garment_id, []);
    map.get(r.garment_id).push(r.season_id);
  }
  return map;
}

function listGarments(db) {
  const seasons = seasonMap(db);
  return db
    .prepare(`${SELECT} ORDER BY g.id DESC`)
    .all()
    .map((r) => ({ ...camelRow(r), seasonIds: seasons.get(r.id) ?? [] }));
}

function listReviews(db, garmentId) {
  return db
    .prepare(
      `SELECT r.id, r.reviewed_on, r.condition_id, c.name AS condition_name, r.notes
       FROM review r JOIN condition c ON c.id = r.condition_id
       WHERE r.garment_id = ? ORDER BY r.reviewed_on DESC, r.id DESC`,
    )
    .all(garmentId)
    .map(camelRow);
}

function getGarment(db, id) {
  const r = db.prepare(`${SELECT} WHERE g.id = ?`).get(Number(id));
  if (!r) throw new Error('La prenda ya no existe');
  const seasonIds = db.prepare('SELECT season_id FROM garment_season WHERE garment_id = ? ORDER BY season_id').all(r.id).map((x) => x.season_id);
  return { ...camelRow(r), seasonIds, reviews: listReviews(db, r.id) };
}

function mustExist(db, id) {
  const g = db.prepare('SELECT * FROM garment WHERE id = ?').get(Number(id));
  if (!g) throw new Error('La prenda ya no existe');
  return g;
}

/** El estado actual de la prenda es el de su última revisión (por fecha y, a igualdad, la más reciente). */
function syncCondition(db, garmentId) {
  const last = db
    .prepare('SELECT condition_id FROM review WHERE garment_id = ? ORDER BY reviewed_on DESC, id DESC LIMIT 1')
    .get(garmentId);
  if (last) {
    db.prepare("UPDATE garment SET condition_id = ?, updated_at = datetime('now') WHERE id = ?").run(last.condition_id, garmentId);
  }
}

function insertReview(db, garmentId, reviewedOn, conditionId, notes) {
  db.prepare('INSERT INTO review(garment_id, reviewed_on, condition_id, notes) VALUES (?,?,?,?)').run(
    garmentId, reviewedOn, conditionId, notes,
  );
  syncCondition(db, garmentId);
}

function saveGarment(db, input) {
  if (!input || typeof input !== 'object') throw new Error('Datos no válidos');
  const isNew = input.id === undefined || input.id === null;
  const old = isNew ? null : mustExist(db, input.id);
  if (old && old.status === 'DISCARDED') throw new Error('La prenda está de baja: reactívala para editarla');

  const typeId = ref(db, 'garment_type', input.typeId, 'Tipo', { required: true, current: old?.type_id });
  const type = db.prepare('SELECT size_system FROM garment_type WHERE id = ?').get(typeId);
  const subtypeId = ref(db, 'garment_subtype', input.subtypeId, 'Subtipo', { current: old?.subtype_id });
  if (subtypeId && db.prepare('SELECT type_id FROM garment_subtype WHERE id = ?').get(subtypeId).type_id !== typeId) {
    throw new Error('El subtipo no corresponde al tipo elegido');
  }
  const primary = ref(db, 'color', input.primaryColorId, 'Color principal', { required: true, current: old?.primary_color_id });
  const secondary = ref(db, 'color', input.secondaryColorId, 'Color secundario', { current: old?.secondary_color_id });
  if (secondary !== null && secondary === primary) throw new Error('El color secundario debe ser distinto del principal');
  const sizeId = ref(db, 'size', input.sizeId, 'Talla', { current: old?.size_id });
  if (sizeId && db.prepare('SELECT size_system FROM size WHERE id = ?').get(sizeId).size_system !== type.size_system) {
    throw new Error('La talla no corresponde al sistema de tallas del tipo');
  }
  const conditionId = ref(db, 'condition', input.conditionId, 'Estado', { required: true, current: old?.condition_id });
  const formalityId = ref(db, 'formality', input.formalityId, 'Formalidad', { current: old?.formality_id });
  const acquiredOn = cleanDate(input.acquiredOn, 'Fecha de adquisición');
  const notes = cleanText(input.notes, 'Notas', 500);
  const seasonIds = [...new Set((Array.isArray(input.seasonIds) ? input.seasonIds : []).map(Number))];
  for (const s of seasonIds) ref(db, 'season', s, 'Temporada', { required: true, current: s });

  return tx(db, () => {
    let id;
    if (isNew) {
      id = Number(
        db
          .prepare(
            `INSERT INTO garment(type_id, subtype_id, primary_color_id, secondary_color_id, size_id, condition_id,
                                 formality_id, acquired_on, notes) VALUES (?,?,?,?,?,?,?,?,?)`,
          )
          .run(typeId, subtypeId, primary, secondary, sizeId, conditionId, formalityId, acquiredOn, notes).lastInsertRowid,
      );
    } else {
      id = old.id;
      db.prepare(
        `UPDATE garment SET type_id=?, subtype_id=?, primary_color_id=?, secondary_color_id=?, size_id=?, condition_id=?,
                formality_id=?, acquired_on=?, notes=?, updated_at=datetime('now') WHERE id=?`,
      ).run(typeId, subtypeId, primary, secondary, sizeId, conditionId, formalityId, acquiredOn, notes, id);
      // Cambiar el estado desde la ficha queda registrado como revisión de hoy (el estado = última revisión).
      if (conditionId !== old.condition_id) insertReview(db, id, today(), conditionId, 'Cambio de estado desde la ficha');
    }
    db.prepare('DELETE FROM garment_season WHERE garment_id = ?').run(id);
    const ins = db.prepare('INSERT INTO garment_season(garment_id, season_id) VALUES (?,?)');
    for (const s of seasonIds) ins.run(id, s);
    return id;
  });
}

function addReview(db, garmentId, input) {
  const g = mustExist(db, garmentId);
  if (g.status === 'DISCARDED') throw new Error('La prenda está de baja');
  const reviewedOn = cleanDate(input?.reviewedOn, 'Fecha de revisión', { required: true });
  const conditionId = ref(db, 'condition', input?.conditionId, 'Estado', { required: true });
  const notes = cleanText(input?.notes, 'Notas', 300);
  return tx(db, () => insertReview(db, g.id, reviewedOn, conditionId, notes));
}

function removeReview(db, reviewId) {
  const r = db.prepare('SELECT garment_id FROM review WHERE id = ?').get(Number(reviewId));
  if (!r) throw new Error('La revisión ya no existe');
  const g = mustExist(db, r.garment_id);
  if (g.status === 'DISCARDED') throw new Error('La prenda está de baja');
  tx(db, () => {
    db.prepare('DELETE FROM review WHERE id = ?').run(Number(reviewId));
    syncCondition(db, g.id);
  });
}

function discardGarment(db, id, input) {
  const g = mustExist(db, id);
  if (g.status === 'DISCARDED') throw new Error('La prenda ya está de baja');
  const discardedOn = cleanDate(input?.discardedOn, 'Fecha de baja', { required: true });
  const reasonId = ref(db, 'disposal_reason', input?.reasonId, 'Motivo', { required: true });
  db.prepare("UPDATE garment SET status='DISCARDED', discarded_on=?, disposal_reason_id=?, updated_at=datetime('now') WHERE id=?").run(
    discardedOn, reasonId, g.id,
  );
}

function reactivateGarment(db, id) {
  const g = mustExist(db, id);
  if (g.status !== 'DISCARDED') throw new Error('La prenda no está de baja');
  db.prepare("UPDATE garment SET status='ACTIVE', discarded_on=NULL, disposal_reason_id=NULL, updated_at=datetime('now') WHERE id=?").run(g.id);
}

/** Devuelve la foto anterior (para borrarla del disco) tras fijar la nueva (o null). */
function setGarmentPhoto(db, id, file) {
  if (file !== null && !PHOTO_FILE.test(String(file))) throw new Error('Nombre de foto no válido');
  const g = mustExist(db, id);
  db.prepare("UPDATE garment SET photo_path = ?, updated_at = datetime('now') WHERE id = ?").run(file, g.id);
  return g.photo_path;
}

module.exports = {
  today, listGarments, getGarment, saveGarment, addReview, removeReview,
  discardGarment, reactivateGarment, setGarmentPhoto, PHOTO_FILE,
};
