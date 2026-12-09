import { catalogIcons, subtypeIcon, typeIcon } from './type-icons';

describe('type-icons', () => {
  it('todos los tipos y subtipos del catálogo tienen icono propio', () => {
    expect(catalogIcons().filter((i) => !i.icon).map((i) => i.name)).toEqual([]);
  });

  it('ningún icono se repite entre tipos y subtipos', () => {
    const seen = new Map<string, string>();
    const dup: string[] = [];
    for (const i of catalogIcons()) {
      const other = seen.get(i.icon!);
      if (other) dup.push(`${other} = ${i.name}`);
      else seen.set(i.icon!, i.name);
    }
    expect(dup).toEqual([]);
  });

  it('no usa emoji de ropa femenina', () => {
    const femenino = ['👚', '👗', '👙', '👡', '👠', '👢', '👒', '👛', '👜', '🎀', '🩱', '👭'];
    expect(catalogIcons().filter((i) => femenino.some((f) => i.icon!.includes(f)))).toEqual([]);
  });

  it('un subtipo desconocido usa el icono de su tipo', () => {
    expect(subtypeIcon('Nuevo', 'Camisa', 'TOP')).toBe(typeIcon('Camisa', 'TOP'));
  });
});
