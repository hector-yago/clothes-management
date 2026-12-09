import { missingIcons, subtypeIcon, typeIcon } from './type-icons';

describe('type-icons', () => {
  it('todos los tipos y subtipos del catálogo tienen icono propio', () => {
    expect(missingIcons()).toEqual([]);
  });

  it('un subtipo desconocido usa el icono de su tipo', () => {
    expect(subtypeIcon('Nuevo', 'Camisa')).toBe(typeIcon('Camisa'));
  });
});
