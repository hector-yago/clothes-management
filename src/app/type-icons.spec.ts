import { SVG_ICON, catalogIcons, typeIcon } from './type-icons';

describe('type-icons', () => {
  it('todos los tipos del catálogo tienen icono propio', () => {
    expect(catalogIcons().filter((i) => !i.icon).map((i) => i.name)).toEqual([]);
  });

  it('ningún icono se repite entre tipos ni con los de categoría', () => {
    const seen = new Map<string, string>();
    const dup: string[] = [];
    const all = [...catalogIcons(), { name: 'categoría Pijamas', icon: SVG_ICON.pajamas }, { name: 'categoría Deportiva', icon: SVG_ICON.sport }];
    for (const i of all) {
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

  it('un tipo desconocido usa el icono genérico', () => {
    expect(typeIcon('Nuevo', 'TOP')).toBe('🏷️');
  });
});
