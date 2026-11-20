import { TestBed } from '@angular/core/testing';
import { Api } from '../api';
import { LOOKUPS, stubMatchMedia, summary } from '../testing';
import { AdvisorPage } from './advisor';

type Internals = {
  ids(): number[];
  addId(id: number): void;
  add(v: string): void;
  remove(id: number): void;
  clear(): void;
};

const neutral = { primaryColorFamily: 'NEUTRAL' as const };
const garments = [
  summary({ id: 1, typeName: 'Camiseta', typeCategory: 'TOP', primaryColorName: 'Blanco', primaryColorHex: '#ffffff', ...neutral }),
  summary({ id: 2, typeName: 'Vaquero', typeCategory: 'BOTTOM', subtypeName: null, primaryColorName: 'Azul vaquero', primaryColorHex: '#4a6a94', ...neutral }),
  summary({ id: 3, typeName: 'Zapatillas', typeCategory: 'FOOTWEAR', subtypeName: null, primaryColorName: 'Negro', primaryColorHex: '#111111', ...neutral }),
  summary({ id: 4, typeName: 'Pantalón', typeCategory: 'BOTTOM', subtypeName: null, primaryColorName: 'Rojo', primaryColorHex: '#d6453d', primaryColorFamily: 'WARM' }),
  summary({ id: 5, typeName: 'Calcetines', typeCategory: 'UNDERWEAR', subtypeName: null }),
  summary({ id: 6, typeName: 'Chaqueta', typeCategory: 'OUTERWEAR', subtypeName: null, status: 'DISCARDED', discardedOn: '2026-01-01' }),
  summary({ id: 7, typeName: 'Pantalón', typeCategory: 'BOTTOM', subtypeName: null, conditionUsable: false, conditionName: 'Malo', primaryColorName: 'Negro', primaryColorHex: '#111111', ...neutral }),
  summary({ id: 8, typeName: 'Cinturón', typeCategory: 'ACCESSORY', subtypeName: null, primaryColorName: 'Negro', primaryColorHex: '#111111', ...neutral }),
  summary({ id: 9, typeName: 'Chaqueta', typeCategory: 'OUTERWEAR', subtypeName: null, primaryColorName: 'Negro', primaryColorHex: '#111111', ...neutral }),
];

describe('AdvisorPage', () => {
  async function render(base?: string) {
    stubMatchMedia();
    const bridge = {
      about: async () => null,
      getSettings: async () => ({ theme: 'light' }),
      listCatalog: async (k: keyof typeof LOOKUPS) => LOOKUPS[k],
      listGarments: vi.fn(async () => garments),
    };
    TestBed.configureTestingModule({ providers: [{ provide: Api, useValue: { available: true, bridge } }] });
    const fixture = TestBed.createComponent(AdvisorPage);
    if (base !== undefined) fixture.componentRef.setInput('base', base);
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, cmp: fixture.componentInstance as unknown as Internals, text: () => el.textContent ?? '' };
  }

  it('sin prendas pide elegir; el selector no ofrece ropa interior ni prendas de baja', async () => {
    const { el, text } = await render();
    expect(text()).toContain('Añade al menos 2 prendas');
    expect(text()).toContain('Aún no hay prendas');
    const options = [...el.querySelectorAll('select option')].map((o) => o.textContent?.trim());
    expect(options.some((o) => o?.startsWith('Calcetines'))).toBe(false);
    expect(options.filter((o) => o?.startsWith('Chaqueta'))).toHaveLength(1); // la de baja no
    expect([...el.querySelectorAll('optgroup')].map((g) => g.getAttribute('label'))).toEqual(
      ['Parte superior', 'Parte inferior', 'Calzado', 'Abrigo', 'Complemento'],
    );
  });

  it('con una sola prenda no hay puntuación pero sí sugerencias', async () => {
    const { fixture, el, cmp, text } = await render();
    cmp.addId(1);
    fixture.detectChanges();
    expect(text()).toContain('Añade al menos 2 prendas');
    expect(text()).toContain('¿Qué le pega?');
    const cats = [...el.querySelectorAll('.cat')].map((c) => c.textContent?.trim());
    expect(cats).toEqual(['Parte inferior', 'Calzado', 'Abrigo', 'Complemento']);
    const suggested = [...el.querySelectorAll('.card')].find((c) => c.textContent?.includes('¿Qué le pega?'))?.textContent ?? '';
    expect(suggested).toContain('Vaquero'); // la prenda en mal estado (id 7) se puede elegir a mano, pero no se sugiere
    expect(suggested).not.toContain('Pantalón · Negro');
  });

  it('puntúa un conjunto completo y explica los motivos', async () => {
    const { fixture, el, cmp, text } = await render();
    cmp.add('1'); cmp.add('2'); cmp.add('3');
    fixture.detectChanges();
    expect(el.querySelector('.score')?.textContent).toContain('90');
    expect(el.querySelector('.verdict')?.textContent).toContain('Pega');
    expect(text()).toContain('Base neutra: combina con todo');
    expect(text()).toContain('Conjunto completo');
    expect(text()).toContain('+5');
  });

  it('avisa de problemas (rojo con vaquero no, pero falta calzado) y muestra el veredicto', async () => {
    const { fixture, el, cmp, text } = await render();
    cmp.addId(1); cmp.addId(4);
    fixture.detectChanges();
    expect(text()).toContain('Falta el calzado');
    expect(text()).toContain('−15');
    expect(el.querySelector('.verdict')?.textContent).toMatch(/Mejorable|Pega|No pega/);
  });

  it('máximo 5 prendas, sin duplicados, y se puede quitar y vaciar', async () => {
    const { fixture, el, cmp } = await render();
    [1, 2, 3, 8, 9, 4].forEach((id) => cmp.addId(id));
    cmp.addId(1);
    expect(cmp.ids()).toEqual([1, 2, 3, 8, 9]);
    fixture.detectChanges();
    await fixture.whenStable(); // ngModel aplica [disabled] de forma asíncrona
    fixture.detectChanges();
    expect((el.querySelector('select') as HTMLSelectElement).disabled).toBe(true);
    cmp.remove(8);
    expect(cmp.ids()).toEqual([1, 2, 3, 9]);
    cmp.add('');
    expect(cmp.ids()).toHaveLength(4);
    cmp.clear();
    expect(cmp.ids()).toEqual([]);
  });

  it('el botón «Añadir» de una sugerencia la incorpora al conjunto', async () => {
    const { fixture, el, cmp } = await render();
    cmp.addId(1);
    fixture.detectChanges();
    const add = [...el.querySelectorAll('.card .item button')].find((b) => b.textContent?.trim() === 'Añadir') as HTMLButtonElement;
    add.click();
    expect(cmp.ids()).toHaveLength(2);
  });

  it('?base=ID empieza con esa prenda; un id inexistente se ignora', async () => {
    expect((await render('2')).cmp.ids()).toEqual([2]);
    TestBed.resetTestingModule();
    expect((await render('999')).cmp.ids()).toEqual([]);
    TestBed.resetTestingModule();
    expect((await render('5')).cmp.ids()).toEqual([]); // ropa interior: no entra
  });
});
