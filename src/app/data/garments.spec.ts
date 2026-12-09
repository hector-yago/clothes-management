import { GarmentInput } from '../api';
import { saveCatalogItem, removeCatalogItem, listCatalog } from './catalogs';
import { today } from './doc';
import { addReview, discardGarment, getGarment, listGarments, reactivateGarment, removeReview, saveGarment, setGarmentPhoto } from './garments';
import { base, fresh, id } from './test-helpers';

describe('prendas', () => {
  it('alta y lectura con nombres, colores, temporadas y sin revisiones', () => {
    const d = fresh();
    const verano = id(d, 'season', 'Verano');
    const gid = saveGarment(d, base(d, { secondaryColorId: id(d, 'color', 'Blanco'), seasonIds: [verano], notes: '  regalo  ' }));
    const g = getGarment(d, gid);
    expect([g.typeName, g.subtypeName, g.primaryColorName, g.secondaryColorHex, g.sizeName, g.notes, g.status]).toEqual(
      ['Camiseta', 'Manga corta', 'Azul', '#ffffff', 'M', 'regalo', 'ACTIVE']);
    expect(g.seasonIds).toEqual([verano]);
    expect(g.reviews).toEqual([]);
    expect(g.lastReviewOn).toBeNull();
    expect(listGarments(d)).toHaveLength(1);
  });

  it('la lista incluye los datos del asesor: categoría, familia, patrón y formalidad', () => {
    const d = fresh();
    const gid = saveGarment(d, base(d, { primaryColorId: id(d, 'color', 'A rayas'), secondaryColorId: id(d, 'color', 'Azul'), formalityId: id(d, 'formality', 'Casual') }));
    const g = listGarments(d).find((x) => x.id === gid)!;
    expect([g.typeCategory, g.primaryColorIsPattern, g.primaryColorFamily, g.secondaryColorIsPattern, g.secondaryColorFamily, g.formalityRank]).toEqual(
      ['TOP', true, null, false, 'COOL', 2]);
    const plainId = saveGarment(d, base(d));
    const plain = listGarments(d).find((x) => x.id === plainId)!;
    expect([plain.secondaryColorIsPattern, plain.secondaryColorFamily, plain.formalityRank]).toEqual([null, null, null]);
  });

  it('la lista va de más reciente a más antigua', () => {
    const d = fresh();
    const a = saveGarment(d, base(d)), b = saveGarment(d, base(d));
    expect(listGarments(d).map((g) => g.id)).toEqual([b, a]);
  });

  it('validaciones de alta', () => {
    const d = fresh();
    const bad = (over: Partial<GarmentInput>, re: string) => expect(() => saveGarment(d, base(d, over))).toThrow(re);
    bad({ typeId: null }, 'Falta «Tipo»');
    bad({ primaryColorId: undefined as never }, 'Falta «Color principal»');
    bad({ conditionId: '' as never }, 'Falta «Estado»');
    bad({ typeId: 9999 }, '«Tipo» no existe');
    bad({ secondaryColorId: id(d, 'color', 'Azul') }, 'distinto del principal');
    bad({ subtypeId: id(d, 'garment_subtype', 'Recto') }, 'subtipo no corresponde');
    bad({ sizeId: id(d, 'size', '42', (r) => r['size_system'] === 'NUMERIC_EU') }, 'talla no corresponde');
    bad({ acquiredOn: '2026-02-30' }, 'fecha válida');
    bad({ acquiredOn: '2999-01-01' }, 'futura');
    bad({ notes: 'x'.repeat(501) }, '500 caracteres');
    bad({ seasonIds: [9999] }, 'Temporada');
    expect(() => saveGarment(d, null as never)).toThrow('Datos no válidos');
  });

  it('no admite valores desactivados en altas, pero sí conservarlos al editar', () => {
    const d = fresh();
    const gid = saveGarment(d, base(d));
    const azul = listCatalog(d, 'colors').find((c) => c['name'] === 'Azul')!;
    saveCatalogItem(d, 'colors', { ...azul, active: false });
    expect(() => saveGarment(d, base(d))).toThrow('desactivado');
    saveGarment(d, { ...base(d), id: gid, notes: 'sigue válida' });
    expect(getGarment(d, gid).notes).toBe('sigue válida');
  });

  it('edición: actualiza campos y temporadas', () => {
    const d = fresh();
    const [pri, ver] = [id(d, 'season', 'Primavera'), id(d, 'season', 'Verano')];
    const gid = saveGarment(d, base(d, { seasonIds: [pri] }));
    saveGarment(d, base(d, { id: gid, primaryColorId: id(d, 'color', 'Rojo'), seasonIds: [ver, ver] }));
    const g = getGarment(d, gid);
    expect(g.primaryColorName).toBe('Rojo');
    expect(g.seasonIds).toEqual([ver]);
    expect(() => saveGarment(d, base(d, { id: 9999 }))).toThrow('ya no existe');
  });

  it('cambiar el estado desde la ficha registra una revisión de hoy', () => {
    const d = fresh();
    const gid = saveGarment(d, base(d));
    saveGarment(d, base(d, { id: gid, conditionId: id(d, 'condition', 'Usado') }));
    const g = getGarment(d, gid);
    expect(g.conditionName).toBe('Usado');
    expect(g.reviews).toHaveLength(1);
    expect(g.reviews[0].reviewedOn).toBe(today());
    saveGarment(d, base(d, { id: gid, conditionId: id(d, 'condition', 'Usado'), notes: 'x' }));
    expect(getGarment(d, gid).reviews).toHaveLength(1);
  });

  it('el estado actual es el de la última revisión por fecha, no por orden de alta', () => {
    const d = fresh();
    const gid = saveGarment(d, base(d));
    addReview(d, gid, { reviewedOn: '2026-06-01', conditionId: id(d, 'condition', 'Usado'), notes: null });
    addReview(d, gid, { reviewedOn: '2026-03-01', conditionId: id(d, 'condition', 'Nuevo'), notes: null });
    let g = getGarment(d, gid);
    expect(g.conditionName).toBe('Usado');
    expect(g.lastReviewOn).toBe('2026-06-01');
    expect(g.reviews.map((r) => r.reviewedOn)).toEqual(['2026-06-01', '2026-03-01']);
    removeReview(d, g.reviews[0].id);
    g = getGarment(d, gid);
    expect(g.conditionName).toBe('Nuevo');
    removeReview(d, g.reviews[0].id);
    expect(getGarment(d, gid).conditionName).toBe('Nuevo');
    expect(() => removeReview(d, 9999)).toThrow('ya no existe');
  });

  it('a igualdad de fecha manda la revisión más reciente', () => {
    const d = fresh();
    const gid = saveGarment(d, base(d));
    addReview(d, gid, { reviewedOn: '2026-06-01', conditionId: id(d, 'condition', 'Usado'), notes: null });
    addReview(d, gid, { reviewedOn: '2026-06-01', conditionId: id(d, 'condition', 'Desgastado'), notes: ' ' });
    const g = getGarment(d, gid);
    expect(g.conditionName).toBe('Desgastado');
    expect(g.reviews[0].notes).toBeNull();
  });

  it('validaciones de revisión', () => {
    const d = fresh();
    const gid = saveGarment(d, base(d));
    const ok = { reviewedOn: '2026-05-01', conditionId: id(d, 'condition', 'Bueno'), notes: null };
    expect(() => addReview(d, gid, { ...ok, reviewedOn: '' })).toThrow('Falta «Fecha de revisión»');
    expect(() => addReview(d, gid, { ...ok, reviewedOn: '2999-01-01' })).toThrow('futura');
    expect(() => addReview(d, gid, { ...ok, conditionId: null })).toThrow('Falta «Estado»');
    expect(() => addReview(d, gid, { ...ok, notes: 'x'.repeat(301) })).toThrow('300 caracteres');
    expect(() => addReview(d, 9999, ok)).toThrow('ya no existe');
  });

  it('baja y reactivación: exige fecha y motivo, bloquea cambios y es reversible', () => {
    const d = fresh();
    const gid = saveGarment(d, base(d));
    const reasonId = id(d, 'disposal_reason', 'Desgaste');
    expect(() => discardGarment(d, gid, { discardedOn: '', reasonId })).toThrow('Falta «Fecha de baja»');
    expect(() => discardGarment(d, gid, { discardedOn: '2026-05-01', reasonId: null })).toThrow('Falta «Motivo»');
    discardGarment(d, gid, { discardedOn: '2026-05-01', reasonId });
    const g = getGarment(d, gid);
    expect([g.status, g.discardedOn, g.disposalReasonName]).toEqual(['DISCARDED', '2026-05-01', 'Desgaste']);
    expect(() => discardGarment(d, gid, { discardedOn: '2026-05-02', reasonId })).toThrow('ya está de baja');
    expect(() => saveGarment(d, base(d, { id: gid }))).toThrow('de baja');
    expect(() => addReview(d, gid, { reviewedOn: '2026-05-02', conditionId: id(d, 'condition', 'Malo'), notes: null })).toThrow('de baja');
    const rid = (() => { reactivateGarment(d, gid); addReview(d, gid, { reviewedOn: '2026-05-03', conditionId: id(d, 'condition', 'Usado'), notes: null }); const r = getGarment(d, gid).reviews[0].id; discardGarment(d, gid, { discardedOn: '2026-05-04', reasonId }); return r; })();
    expect(() => removeReview(d, rid)).toThrow('de baja');
    reactivateGarment(d, gid);
    const back = getGarment(d, gid);
    expect([back.status, back.discardedOn, back.disposalReasonId]).toEqual(['ACTIVE', null, null]);
    expect(() => reactivateGarment(d, gid)).toThrow('no está de baja');
  });

  it('un valor de catálogo usado por una prenda no se puede borrar', () => {
    const d = fresh();
    saveGarment(d, base(d, { formalityId: id(d, 'formality', 'Casual') }));
    const f = listCatalog(d, 'formalities').find((x) => x['name'] === 'Casual')!;
    expect(f.inUse).toBe(1);
    expect(() => removeCatalogItem(d, 'formalities', f.id)).toThrow('en uso');
  });

  it('fotos: solo nombres válidos y devuelve la anterior', () => {
    const d = fresh();
    const gid = saveGarment(d, base(d));
    const f1 = '11111111-1111-1111-1111-111111111111.jpg';
    expect(() => setGarmentPhoto(d, gid, '../x.png')).toThrow('no válido');
    expect(setGarmentPhoto(d, gid, f1)).toBeNull();
    expect(getGarment(d, gid).photoPath).toBe(f1);
    expect(setGarmentPhoto(d, gid, null)).toBe(f1);
    expect(getGarment(d, gid).photoPath).toBeNull();
    expect(() => setGarmentPhoto(d, 9999, null)).toThrow('ya no existe');
  });
});
