'use strict';
const { toCsv } = require('./csv');

/**
 * Objetivos de cantidad por tipo (y, opcionalmente, por subtipo).
 * «Tengo» = prendas ACTIVAS con estado utilizable. Un objetivo de tipo cuenta todas las del tipo;
 * uno de subtipo, solo las de ese subtipo. Las de mal estado (no utilizables) se informan aparte.
 */
const SELECT = `
  SELECT x.id, x.type_id, t.name AS type_name, x.subtype_id, s.name AS subtype_name, x.desired_qty,
    (SELECT COUNT(*) FROM garment g JOIN condition c ON c.id = g.condition_id
      WHERE g.status = 'ACTIVE' AND c.usable = 1 AND g.type_id = x.type_id
        AND (x.subtype_id IS NULL OR g.subtype_id = x.subtype_id)) AS have,
    (SELECT COUNT(*) FROM garment g JOIN condition c ON c.id = g.condition_id
      WHERE g.status = 'ACTIVE' AND c.usable = 0 AND g.type_id = x.type_id
        AND (x.subtype_id IS NULL OR g.subtype_id = x.subtype_id)) AS unusable
  FROM target x
  JOIN garment_type t ON t.id = x.type_id
  LEFT JOIN garment_subtype s ON s.id = x.subtype_id`;

function toRow(r) {
  return {
    id: r.id, typeId: r.type_id, typeName: r.type_name, subtypeId: r.subtype_id, subtypeName: r.subtype_name,
    desiredQty: r.desired_qty, have: r.have, unusable: r.unusable, missing: Math.max(0, r.desired_qty - r.have),
  };
}

function listTargets(db) {
  return db
    .prepare(`${SELECT} ORDER BY t.sort, t.name, x.subtype_id IS NOT NULL, s.sort, s.name`)
    .all()
    .map(toRow);
}

function cleanQty(raw) {
  const n = Number(raw);
  if (raw === null || raw === undefined || raw === '' || !Number.isInteger(n) || n < 0 || n > 999) {
    throw new Error('«Cantidad» debe ser un entero entre 0 y 999');
  }
  return n;
}

function addTarget(db, input) {
  if (!input || typeof input !== 'object') throw new Error('Datos no válidos');
  const typeId = Number(input.typeId);
  const type = Number.isInteger(typeId) ? db.prepare('SELECT active FROM garment_type WHERE id = ?').get(typeId) : null;
  if (!type) throw new Error('«Tipo» no existe');
  if (!type.active) throw new Error('«Tipo» está desactivado');
  let subtypeId = null;
  if (input.subtypeId !== null && input.subtypeId !== undefined && input.subtypeId !== '') {
    subtypeId = Number(input.subtypeId);
    const st = Number.isInteger(subtypeId) ? db.prepare('SELECT type_id, active FROM garment_subtype WHERE id = ?').get(subtypeId) : null;
    if (!st) throw new Error('«Subtipo» no existe');
    if (st.type_id !== typeId) throw new Error('El subtipo no corresponde al tipo elegido');
    if (!st.active) throw new Error('«Subtipo» está desactivado');
  }
  const qty = cleanQty(input.desiredQty);
  const dup = db
    .prepare('SELECT 1 FROM target WHERE type_id = ? AND COALESCE(subtype_id, 0) = COALESCE(?, 0)')
    .get(typeId, subtypeId);
  if (dup) throw new Error('Ya hay un objetivo para ese tipo y subtipo');
  return Number(
    db.prepare('INSERT INTO target(type_id, subtype_id, desired_qty) VALUES (?,?,?)').run(typeId, subtypeId, qty).lastInsertRowid,
  );
}

function setTargetQty(db, id, qty) {
  const q = cleanQty(qty);
  const r = db.prepare('UPDATE target SET desired_qty = ? WHERE id = ?').run(q, Number(id));
  if (r.changes === 0) throw new Error('El objetivo ya no existe');
}

function removeTarget(db, id) {
  const r = db.prepare('DELETE FROM target WHERE id = ?').run(Number(id));
  if (r.changes === 0) throw new Error('El objetivo ya no existe');
}

/** CSV de la lista de compra: solo lo que falta. */
function shoppingCsv(rows) {
  return toCsv(
    ['Tipo', 'Subtipo', 'Objetivo', 'Tengo', 'Faltan'],
    rows.filter((r) => r.missing > 0).map((r) => [r.typeName, r.subtypeName ?? '', r.desiredQty, r.have, r.missing]),
  );
}

module.exports = { listTargets, addTarget, setTargetQty, removeTarget, shoppingCsv };
