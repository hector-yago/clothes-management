import type { TargetColor, TargetInput, TargetRow } from '../api';
import { Doc, Row, findRow, nextId } from './doc';

/**
 * Objetivos de cantidad por tipo (y, opcionalmente, por subtipo).
 * «Tengo» = prendas ACTIVAS con estado utilizable. Un objetivo de tipo cuenta todas las del tipo;
 * uno de subtipo, solo las de ese subtipo. Las de mal estado (no utilizables) se informan aparte.
 */
function counts(doc: Doc, x: Row): { have: number; unusable: number; usableColors: unknown[] } {
  let have = 0, unusable = 0;
  const usableColors: unknown[] = [];
  for (const g of doc.tables.garment) {
    if (g['status'] !== 'ACTIVE' || g['type_id'] !== x['type_id']) continue;
    if (x['subtype_id'] !== null && g['subtype_id'] !== x['subtype_id']) continue;
    if (findRow(doc, 'condition', g['condition_id'])!['usable']) { have++; usableColors.push(g['primary_color_id']); }
    else unusable++;
  }
  return { have, unusable, usableColors };
}

/** Colores pedidos de un objetivo (`colors`: ids separados por comas, uno por prenda deseada). */
export function parseColors(raw: unknown): number[] {
  return String(raw ?? '').split(',').filter((v) => v !== '').map(Number);
}

const order = (doc: Doc, x: Row): [number, string, number, number, string] => {
  const t = findRow(doc, 'garment_type', x['type_id'])!;
  const s = x['subtype_id'] === null ? null : findRow(doc, 'garment_subtype', x['subtype_id'])!;
  return [Number(t['sort']), String(t['name']), s ? 1 : 0, s ? Number(s['sort']) : 0, s ? String(s['name']) : ''];
};

export function listTargets(doc: Doc): TargetRow[] {
  return [...doc.tables.target]
    .sort((a, b) => {
      const p = order(doc, a), q = order(doc, b);
      return p[0] - q[0] || p[1].localeCompare(q[1], 'es') || p[2] - q[2] || p[3] - q[3] || p[4].localeCompare(q[4], 'es');
    })
    .map((x) => {
      const t = findRow(doc, 'garment_type', x['type_id'])!;
      const s = x['subtype_id'] === null ? null : findRow(doc, 'garment_subtype', x['subtype_id'])!;
      const { have, unusable, usableColors } = counts(doc, x);
      const desiredQty = x['desired_qty'] as number;
      const free = [...usableColors];
      const wanted = parseColors(x['colors']).slice(0, desiredQty);
      // Un color agrupador (Azul) lo cubre también una prenda de un subcolor (Azul claro). Primero los exactos.
      const parentOf = (id: unknown) => findRow(doc, 'color', id)?.['parent_id'] ?? null;
      const covered = wanted.map(() => false);
      wanted.forEach((colorId, k) => {
        const i = free.indexOf(colorId);
        if (i >= 0) { free.splice(i, 1); covered[k] = true; }
      });
      wanted.forEach((colorId, k) => {
        if (covered[k]) return;
        const i = free.findIndex((f) => parentOf(f) === colorId);
        if (i >= 0) { free.splice(i, 1); covered[k] = true; }
      });
      const colors: TargetColor[] = wanted.map((colorId, k) => {
        const c = findRow(doc, 'color', colorId);
        return { colorId, name: c ? String(c['name']) : '?', hex: c ? String(c['hex']) : '#9aa1ae', covered: covered[k] };
      });
      return {
        id: x['id'] as number, typeId: x['type_id'] as number, typeName: String(t['name']), subtypeId: s ? (s['id'] as number) : null,
        subtypeName: s ? String(s['name']) : null, desiredQty, have, unusable, missing: Math.max(0, desiredQty - have), colors,
      };
    });
}

function cleanQty(raw: unknown): number {
  const n = Number(raw);
  if (raw === null || raw === undefined || raw === '' || !Number.isInteger(n) || n < 0 || n > 999) {
    throw new Error('«Cantidad» debe ser un entero entre 0 y 999');
  }
  return n;
}

export function addTarget(doc: Doc, input: TargetInput): number {
  if (!input || typeof input !== 'object') throw new Error('Datos no válidos');
  const type = findRow(doc, 'garment_type', input.typeId);
  if (!type) throw new Error('«Tipo» no existe');
  if (!type['active']) throw new Error('«Tipo» está desactivado');
  const typeId = type['id'] as number;
  let subtypeId: number | null = null;
  if (input.subtypeId !== null && input.subtypeId !== undefined && (input.subtypeId as unknown) !== '') {
    const st = findRow(doc, 'garment_subtype', input.subtypeId);
    if (!st) throw new Error('«Subtipo» no existe');
    if (st['type_id'] !== typeId) throw new Error('El subtipo no corresponde al tipo elegido');
    if (!st['active']) throw new Error('«Subtipo» está desactivado');
    subtypeId = st['id'] as number;
  }
  const qty = cleanQty(input.desiredQty);
  if (doc.tables.target.some((x) => x['type_id'] === typeId && x['subtype_id'] === subtypeId)) {
    throw new Error('Ya hay un objetivo para ese tipo y subtipo');
  }
  const id = nextId(doc, 'target');
  doc.tables.target.push({ id, type_id: typeId, subtype_id: subtypeId, desired_qty: qty, colors: '' });
  return id;
}

export function setTargetQty(doc: Doc, id: unknown, qty: unknown): void {
  const q = cleanQty(qty);
  const x = findRow(doc, 'target', id);
  if (!x) throw new Error('El objetivo ya no existe');
  x['desired_qty'] = q;
}

export function removeTarget(doc: Doc, id: unknown): void {
  const x = findRow(doc, 'target', id);
  if (!x) throw new Error('El objetivo ya no existe');
  doc.tables.target = doc.tables.target.filter((r) => r !== x);
}

/** Fija los colores pedidos (uno por prenda deseada, como mucho tantos como la cantidad objetivo). */
export function setTargetColors(doc: Doc, id: unknown, colorIds: unknown): void {
  const x = findRow(doc, 'target', id);
  if (!x) throw new Error('El objetivo ya no existe');
  if (!Array.isArray(colorIds)) throw new Error('Datos no válidos');
  if (colorIds.length > (x['desired_qty'] as number)) throw new Error('Hay más colores que prendas deseadas');
  const ids = colorIds.map((c) => {
    const row = findRow(doc, 'color', c);
    if (!row) throw new Error('«Color» no existe');
    return row['id'] as number;
  });
  x['colors'] = ids.join(',');
}
