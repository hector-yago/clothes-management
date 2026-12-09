import { TestBed } from '@angular/core/testing';
import { Api, TargetRow } from '../api';
import { LOOKUPS, stubMatchMedia } from '../testing';
import { TargetsPage } from './targets';

const row = (o: Partial<TargetRow>): TargetRow => ({
  id: 1, typeId: 1, typeName: 'Camiseta', subtypeId: null, subtypeName: null, desiredQty: 10, have: 8, unusable: 1, missing: 2, ...o,
});

type Entry = { key: string; typeId: number; subtypeId: number | null; name: string; row: TargetRow | null };
type Group = { typeId: number; name: string; entries: Entry[]; desired: number; have: number; leaf: boolean };
type Internals = {
  groups(): Group[];
  toggle(typeId: number): void;
  pick(c: string | null): void;
  toggleAll(open: boolean): void;
  step(e: Entry, d: number): Promise<void>;
  setQty(e: Entry, q: number): Promise<void>;
  copy(): Promise<void>;
  exportCsv(): Promise<void>;
};

describe('TargetsPage', () => {
  let bridge: Record<string, ReturnType<typeof vi.fn>>;
  let rows: TargetRow[];

  async function render(initial: TargetRow[]) {
    stubMatchMedia();
    rows = initial;
    bridge = {
      about: vi.fn(async () => null),
      getSettings: vi.fn(async () => ({ theme: 'light' })),
      storageStatus: vi.fn(async () => ({ persisted: true, usage: 1048576, quota: 104857600, nearLimit: false })),
      listCatalog: vi.fn(async (k: keyof typeof LOOKUPS) => LOOKUPS[k]),
      listTargets: vi.fn(async () => rows),
      addTarget: vi.fn(async () => 9),
      setTargetQty: vi.fn(async () => undefined),
      removeTarget: vi.fn(async () => undefined),
      exportShoppingCsv: vi.fn(async () => ({ path: 'x.csv', count: 2 })),
    };
    TestBed.configureTestingModule({ providers: [{ provide: Api, useValue: { available: true, bridge } }] });
    const fixture = TestBed.createComponent(TargetsPage);
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement, cmp: fixture.componentInstance as unknown as Internals };
  }

  const data = [
    row({ typeId: 1, typeName: 'Camiseta' }),
    row({ id: 2, typeId: 2, subtypeId: 11, typeName: 'Zapatos', subtypeName: 'Bota', desiredQty: 14, have: 10, missing: 4 }),
    row({ id: 3, typeName: 'Vaquero', desiredQty: 4, have: 5, missing: 0, unusable: 0 }),
  ];

  it('lista todos los tipos y subtipos activos agrupados, con o sin objetivo', async () => {
    const { cmp } = await render([row({ id: 2, subtypeId: 10, subtypeName: 'Polo', desiredQty: 3, have: 1, missing: 2 })]);
    const g = cmp.groups();
    expect(g.map((x) => x.name)).toEqual(['Camiseta', 'Zapatos', 'Cinturón']);
    expect(g[0].entries.map((e) => e.name)).toEqual(['Polo']); // «Antigua» está desactivado y no tiene objetivo
    expect(g[0].entries[0].row?.desiredQty).toBe(3);
    expect(g[0]).toMatchObject({ desired: 3, have: 1, leaf: false });
    expect(g[1].entries.map((e) => e.name)).toEqual(['Bota']);
    expect(g[2]).toMatchObject({ leaf: true, desired: 0 });
    expect(g[2].entries[0].name).toBe('Cinturón');
  });

  it('un objetivo general de un tipo con subtipos aparece como línea aparte', async () => {
    const { cmp } = await render([row({})]);
    expect(cmp.groups()[0].entries.map((e) => e.name)).toEqual(['General (sin subtipo)', 'Polo']);
  });

  it('abrir y cerrar un tipo muestra u oculta sus subtipos', async () => {
    const { fixture, el, cmp } = await render([]);
    cmp.pick('OTHER');
    fixture.detectChanges();
    expect(el.textContent).not.toContain('Polo');
    cmp.toggle(1);
    fixture.detectChanges();
    expect(el.textContent).toContain('Polo');
    expect(el.querySelector('.head')!.getAttribute('aria-expanded')).toBe('true');
    cmp.toggleAll(false);
    fixture.detectChanges();
    expect(el.textContent).not.toContain('Polo');
    cmp.toggleAll(true);
    fixture.detectChanges();
    expect(el.textContent).toContain('Bota');
  });

  it('la pantalla inicial muestra las categorías y al elegir una aparecen sus tipos; «Prendas deseadas» es el título', async () => {
    const { fixture, el, cmp } = await render([]);
    expect(el.querySelector('h2')!.textContent).toBe('Prendas deseadas');
    expect(el.textContent).not.toContain('Cuántas prendas quieres');
    const tiles = [...el.querySelectorAll('.cat .lbl')].map((x) => x.textContent);
    expect(tiles).toEqual(['Parte de arriba', 'Prendas de abrigo', 'Ropa interior', 'Calzado', 'Complementos', 'Partes de abajo', 'Pijamas', 'Deportiva', 'Otros']);
    expect(el.textContent).not.toContain('Camiseta');
    cmp.pick('OTHER');
    fixture.detectChanges();
    expect(el.textContent).toContain('Camiseta');
    cmp.pick(null);
    fixture.detectChanges();
    expect(el.querySelectorAll('.cat').length).toBe(9);
  });

  it('sin objetivos o sin faltas muestra los avisos correspondientes', async () => {
    expect((await render([])).el.textContent).toContain('Define objetivos para ver qué comprar');
    TestBed.resetTestingModule();
    expect((await render([row({ missing: 0, have: 10 })])).el.textContent).toContain('No te falta nada');
  });

  it('+ crea el objetivo si no existía y − o editar lo cambian; recarga también al fallar', async () => {
    const { cmp } = await render([row({ id: 2, subtypeId: 10, subtypeName: 'Polo', desiredQty: 3, have: 1, missing: 2 })]);
    const [polo] = cmp.groups()[0].entries;
    const bota = cmp.groups()[1].entries[0];
    await cmp.step(bota, 1);
    expect(bridge['addTarget']).toHaveBeenCalledWith({ typeId: 2, subtypeId: 11, desiredQty: 1 });
    await cmp.step(polo, -1);
    expect(bridge['setTargetQty']).toHaveBeenCalledWith(2, 2);
    await cmp.setQty(bota, 0); // sin objetivo y a 0: no crea nada
    expect(bridge['addTarget']).toHaveBeenCalledTimes(1);
    const calls = bridge['listTargets'].mock.calls.length;
    bridge['setTargetQty'].mockRejectedValueOnce(new Error('«Cantidad» debe ser un entero entre 0 y 999'));
    await cmp.setQty(polo, NaN);
    expect(bridge['listTargets']).toHaveBeenCalledTimes(calls + 1);
  });

  it('copiar y exportar', async () => {
    const { cmp } = await render(data);
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await cmp.copy();
    expect(writeText).toHaveBeenCalledWith('- Camiseta: 2\n- Zapatos · Bota: 4');
    await cmp.exportCsv();
    expect(bridge['exportShoppingCsv']).toHaveBeenCalled();
    bridge['exportShoppingCsv'].mockResolvedValueOnce(null); // cancelado
    await cmp.exportCsv();
  });
});
