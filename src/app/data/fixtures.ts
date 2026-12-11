import type { Doc } from './doc';

/** Documento guardado por la versión 1 (antes de la migración 2): sin `meta.createdAt` y sin tablas vacías. */
export const DOC_V1_FIXTURE: Doc = {
  version: 1,
  meta: { theme: 'dark' },
  tables: {
    garment_type: [{ id: 1, name: 'Camiseta', category: 'TOP', size_system: 'LETTER', active: 1, sort: 1 }],
    color: [{ id: 1, name: 'Azul', hex: '#2f6fdd', family: 'COOL', is_pattern: 0, parent_id: null, active: 1, sort: 1 }],
    condition: [{ id: 1, name: 'Bueno', rank: 2, usable: 1, active: 1 }],
    garment: [{
      id: 1, type_id: 1, subtype_id: null, primary_color_id: 1, secondary_color_id: null, size_id: null, condition_id: 1,
      formality_id: null, acquired_on: '2026-01-15', photo_path: null, notes: 'del fixture', status: 'ACTIVE',
      discarded_on: null, disposal_reason_id: null, created_at: '2026-01-15 10:00:00', updated_at: '2026-01-15 10:00:00',
    }],
  } as unknown as Doc['tables'],
};
