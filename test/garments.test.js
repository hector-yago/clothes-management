'use strict';
const test = require('node:test');
const assert = require('node:assert');
const db_ = require('../electron/db');
const g_ = require('../electron/garments');

const fresh = () => db_.open(':memory:');
const id = (db, table, name, extra = '') => db.prepare(`SELECT id FROM ${table} WHERE name = ? ${extra}`).get(name).id;

function base(db, over = {}) {
  return {
    typeId: id(db, 'garment_type', 'Camiseta'),
    subtypeId: id(db, 'garment_subtype', 'Manga corta', "AND type_id = (SELECT id FROM garment_type WHERE name='Camiseta')"),
    primaryColorId: id(db, 'color', 'Azul'),
    sizeId: id(db, 'size', 'M', "AND size_system = 'LETTER'"),
    conditionId: id(db, 'condition', 'Bueno'),
    acquiredOn: '2026-01-15',
    seasonIds: [],
    ...over,
  };
}
const cond = (db, name) => id(db, 'condition', name);
const get = (db, gid) => g_.getGarment(db, gid);

test('alta y lectura con nombres, colores, temporadas y sin revisiones', () => {
  const db = fresh();
  const verano = id(db, 'season', 'Verano');
  const gid = g_.saveGarment(db, base(db, { secondaryColorId: id(db, 'color', 'Blanco'), seasonIds: [verano], notes: '  regalo  ' }));
  const g = get(db, gid);
  assert.strictEqual(g.typeName, 'Camiseta');
  assert.strictEqual(g.subtypeName, 'Manga corta');
  assert.strictEqual(g.primaryColorName, 'Azul');
  assert.strictEqual(g.secondaryColorHex, '#ffffff');
  assert.strictEqual(g.sizeName, 'M');
  assert.strictEqual(g.notes, 'regalo');
  assert.strictEqual(g.status, 'ACTIVE');
  assert.deepStrictEqual(g.seasonIds, [verano]);
  assert.deepStrictEqual(g.reviews, []);
  assert.strictEqual(g.lastReviewOn, null);
  assert.strictEqual(g_.listGarments(db).length, 1);
});

test('la lista incluye los datos del asesor: categoría, familia, patrón y formalidad', () => {
  const db = fresh();
  const gid = g_.saveGarment(db, base(db, { primaryColorId: id(db, 'color', 'A rayas'), secondaryColorId: id(db, 'color', 'Azul'), formalityId: id(db, 'formality', 'Casual') }));
  const g = g_.listGarments(db).find((x) => x.id === gid);
  assert.strictEqual(g.typeCategory, 'TOP');
  assert.strictEqual(g.primaryColorIsPattern, true);
  assert.strictEqual(g.primaryColorFamily, null);
  assert.strictEqual(g.secondaryColorIsPattern, false);
  assert.strictEqual(g.secondaryColorFamily, 'COOL');
  assert.strictEqual(g.formalityRank, 2);
  const plainId = g_.saveGarment(db, base(db));
  const plain = g_.listGarments(db).find((x) => x.id === plainId);
  assert.strictEqual(plain.secondaryColorIsPattern, null);
  assert.strictEqual(plain.formalityRank, null);
});

test('validaciones de alta', () => {
  const db = fresh();
  const bad = (over, re) => assert.throws(() => g_.saveGarment(db, base(db, over)), re);
  bad({ typeId: null }, /Falta «Tipo»/);
  bad({ primaryColorId: undefined }, /Falta «Color principal»/);
  bad({ conditionId: '' }, /Falta «Estado»/);
  bad({ typeId: 9999 }, /«Tipo» no existe/);
  bad({ secondaryColorId: id(db, 'color', 'Azul') }, /distinto del principal/);
  bad({ subtypeId: id(db, 'garment_subtype', 'Recto') }, /subtipo no corresponde/);
  bad({ sizeId: id(db, 'size', '42', "AND size_system = 'NUMERIC_EU'") }, /talla no corresponde/);
  bad({ acquiredOn: '2026-02-30' }, /fecha válida/);
  bad({ acquiredOn: '2999-01-01' }, /futura/);
  bad({ notes: 'x'.repeat(501) }, /500 caracteres/);
  bad({ seasonIds: [9999] }, /Temporada/);
  assert.throws(() => g_.saveGarment(db, null), /Datos no válidos/);
});

test('no admite valores desactivados en altas, pero sí conservarlos al editar', () => {
  const db = fresh();
  const gid = g_.saveGarment(db, base(db));
  const azul = db_.listCatalog(db, 'colors').find((c) => c.name === 'Azul');
  db_.saveCatalogItem(db, 'colors', { ...azul, active: false });
  assert.throws(() => g_.saveGarment(db, base(db)), /desactivado/);
  g_.saveGarment(db, { ...base(db), id: gid, notes: 'sigue válida' });
  assert.strictEqual(get(db, gid).notes, 'sigue válida');
});

test('edición: actualiza campos y temporadas', () => {
  const db = fresh();
  const [pri, ver] = [id(db, 'season', 'Primavera'), id(db, 'season', 'Verano')];
  const gid = g_.saveGarment(db, base(db, { seasonIds: [pri] }));
  g_.saveGarment(db, base(db, { id: gid, primaryColorId: id(db, 'color', 'Rojo'), seasonIds: [ver, ver] }));
  const g = get(db, gid);
  assert.strictEqual(g.primaryColorName, 'Rojo');
  assert.deepStrictEqual(g.seasonIds, [ver]);
  assert.throws(() => g_.saveGarment(db, base(db, { id: 9999 })), /ya no existe/);
});

test('cambiar el estado desde la ficha registra una revisión de hoy', () => {
  const db = fresh();
  const gid = g_.saveGarment(db, base(db));
  g_.saveGarment(db, base(db, { id: gid, conditionId: cond(db, 'Usado') }));
  const g = get(db, gid);
  assert.strictEqual(g.conditionName, 'Usado');
  assert.strictEqual(g.reviews.length, 1);
  assert.strictEqual(g.reviews[0].reviewedOn, g_.today());
  g_.saveGarment(db, base(db, { id: gid, conditionId: cond(db, 'Usado'), notes: 'x' }));
  assert.strictEqual(get(db, gid).reviews.length, 1);
});

test('el estado actual es el de la última revisión por fecha, no por orden de alta', () => {
  const db = fresh();
  const gid = g_.saveGarment(db, base(db));
  g_.addReview(db, gid, { reviewedOn: '2026-06-01', conditionId: cond(db, 'Usado') });
  g_.addReview(db, gid, { reviewedOn: '2026-03-01', conditionId: cond(db, 'Nuevo') });
  let g = get(db, gid);
  assert.strictEqual(g.conditionName, 'Usado');
  assert.strictEqual(g.lastReviewOn, '2026-06-01');
  assert.deepStrictEqual(g.reviews.map((r) => r.reviewedOn), ['2026-06-01', '2026-03-01']);
  g_.removeReview(db, g.reviews[0].id);
  g = get(db, gid);
  assert.strictEqual(g.conditionName, 'Nuevo');
  g_.removeReview(db, g.reviews[0].id);
  assert.strictEqual(get(db, gid).conditionName, 'Nuevo');
  assert.throws(() => g_.removeReview(db, 9999), /ya no existe/);
});

test('validaciones de revisión', () => {
  const db = fresh();
  const gid = g_.saveGarment(db, base(db));
  const ok = { reviewedOn: '2026-05-01', conditionId: cond(db, 'Bueno') };
  assert.throws(() => g_.addReview(db, gid, { ...ok, reviewedOn: '' }), /Falta «Fecha de revisión»/);
  assert.throws(() => g_.addReview(db, gid, { ...ok, reviewedOn: '2999-01-01' }), /futura/);
  assert.throws(() => g_.addReview(db, gid, { ...ok, conditionId: null }), /Falta «Estado»/);
  assert.throws(() => g_.addReview(db, gid, { ...ok, notes: 'x'.repeat(301) }), /300 caracteres/);
  assert.throws(() => g_.addReview(db, 9999, ok), /ya no existe/);
});

test('baja y reactivación: exige fecha y motivo, bloquea cambios y es reversible', () => {
  const db = fresh();
  const gid = g_.saveGarment(db, base(db));
  const reason = id(db, 'disposal_reason', 'Desgaste');
  assert.throws(() => g_.discardGarment(db, gid, { reasonId: reason }), /Falta «Fecha de baja»/);
  assert.throws(() => g_.discardGarment(db, gid, { discardedOn: '2026-05-01' }), /Falta «Motivo»/);
  g_.discardGarment(db, gid, { discardedOn: '2026-05-01', reasonId: reason });
  const g = get(db, gid);
  assert.deepStrictEqual([g.status, g.discardedOn, g.disposalReasonName], ['DISCARDED', '2026-05-01', 'Desgaste']);
  assert.throws(() => g_.discardGarment(db, gid, { discardedOn: '2026-05-02', reasonId: reason }), /ya está de baja/);
  assert.throws(() => g_.saveGarment(db, base(db, { id: gid })), /de baja/);
  assert.throws(() => g_.addReview(db, gid, { reviewedOn: '2026-05-02', conditionId: cond(db, 'Malo') }), /de baja/);
  g_.reactivateGarment(db, gid);
  const back = get(db, gid);
  assert.deepStrictEqual([back.status, back.discardedOn, back.disposalReasonId], ['ACTIVE', null, null]);
  assert.throws(() => g_.reactivateGarment(db, gid), /no está de baja/);
});

test('un valor de catálogo usado por una prenda no se puede borrar', () => {
  const db = fresh();
  g_.saveGarment(db, base(db, { formalityId: id(db, 'formality', 'Casual') }));
  const f = db_.listCatalog(db, 'formalities').find((x) => x.name === 'Casual');
  assert.strictEqual(f.inUse, 1);
  assert.throws(() => db_.removeCatalogItem(db, 'formalities', f.id), /en uso/);
});

test('fotos: solo nombres de fichero válidos y devuelve la anterior', () => {
  const db = fresh();
  const gid = g_.saveGarment(db, base(db));
  const f1 = '11111111-1111-1111-1111-111111111111.jpg';
  assert.throws(() => g_.setGarmentPhoto(db, gid, '../x.png'), /no válido/);
  assert.strictEqual(g_.setGarmentPhoto(db, gid, f1), null);
  assert.strictEqual(get(db, gid).photoPath, f1);
  assert.strictEqual(g_.setGarmentPhoto(db, gid, null), f1);
  assert.strictEqual(get(db, gid).photoPath, null);
});
