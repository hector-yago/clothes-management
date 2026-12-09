import { TestBed } from '@angular/core/testing';
import { Api } from '../api';
import { LOOKUPS, stubMatchMedia, summary } from '../testing';
import { StatsPage } from './stats';

type Internals = {
  f(): { typeId: number | null; subtypeId: number | null; status: string };
  set(k: string, v: unknown): void;
  setType(id: number | null): void;
  reset(): void;
  exportCsv(): Promise<void>;
  view: { set(v: string): void };
  sizeOptions(): { id: number; label: string }[];
  yearOptions(): number[];
};

describe('StatsPage', () => {
  const garments = [
    summary({ id: 1, typeId: 1, typeName: 'Camiseta', subtypeId: 10, subtypeName: 'Polo', acquiredOn: '2024-05-01', lastReviewOn: null }),
    summary({ id: 2, typeId: 1, typeName: 'Camiseta', subtypeId: null, subtypeName: null, conditionId: 41, conditionName: 'Malo', conditionUsable: false, conditionRank: 5, acquiredOn: '2026-02-01', lastReviewOn: '2026-11-01' }),
    summary({ id: 3, typeId: 2, typeName: 'Zapatos', subtypeId: 11, subtypeName: 'Bota', sizeId: 32, acquiredOn: null, lastReviewOn: '2026-11-01' }),
    summary({ id: 4, status: 'DISCARDED', discardedOn: '2026-10-01', typeName: 'Vaquero', typeId: 3 }),
  ];
  let bridge: Record<string, ReturnType<typeof vi.fn>>;

  async function render(list = garments) {
    stubMatchMedia();
    bridge = {
      about: vi.fn(async () => null),
      getSettings: vi.fn(async () => ({ theme: 'light' })),
      storageStatus: vi.fn(async () => ({ persisted: true, usage: 1048576, quota: 104857600, nearLimit: false })),
      listCatalog: vi.fn(async (k: keyof typeof LOOKUPS) => LOOKUPS[k]),
      listGarments: vi.fn(async () => list),
      saveCsv: vi.fn(async () => ({ path: 'x.csv', count: 3 })),
    };
    TestBed.configureTestingModule({ providers: [{ provide: Api, useValue: { available: true, bridge } }] });
    const fixture = TestBed.createComponent(StatsPage);
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const tiles = () => [...el.querySelectorAll('.tile')].map((t) => `${t.querySelector('.l')?.textContent}=${t.querySelector('.v')?.textContent}`);
    return { fixture, el, tiles, cmp: fixture.componentInstance as unknown as Internals };
  }

  it('KPIs y gráficas de las prendas activas', async () => {
    const { el, tiles } = await render();
    expect(tiles()).toEqual(['Prendas=3', 'Utilizables=2', 'En mal estado=1', 'Pendientes de revisión=1']);
    expect(el.querySelectorAll('app-bar-list').length).toBe(3);
    expect(el.querySelector('app-columns')).toBeTruthy();
    expect(el.textContent).toContain('1 prenda sin fecha de adquisición');
    expect(el.querySelectorAll('section tbody tr').length).toBe(3); // detalle: Camiseta·Polo, Camiseta·—, Zapatos·Bota
  });

  it('los filtros recalculan todo; el subtipo depende del tipo y se reinicia', async () => {
    const { fixture, el, tiles, cmp } = await render();
    cmp.setType(1);
    fixture.detectChanges();
    expect(tiles()[0]).toBe('Prendas=2');
    cmp.set('subtypeId', 10);
    fixture.detectChanges();
    expect(tiles()[0]).toBe('Prendas=1');
    cmp.setType(2);
    expect(cmp.f().subtypeId).toBeNull();
    cmp.set('status', 'ALL');
    cmp.setType(null);
    fixture.detectChanges();
    expect(tiles()[0]).toBe('Prendas=4');
    expect(el.textContent).toContain('activas y de baja');
    cmp.set('year', 'none');
    fixture.detectChanges();
    expect(tiles()[0]).toBe('Prendas=1'); // solo los zapatos no tienen fecha
  });

  it('limpiar filtros, y aviso sin resultados', async () => {
    const { fixture, el, tiles, cmp } = await render();
    expect(el.textContent).not.toContain('Limpiar filtros');
    cmp.set('colorId', 21);
    fixture.detectChanges();
    expect(el.textContent).toContain('No hay prendas con estos filtros');
    expect(el.textContent).toContain('Limpiar filtros');
    cmp.reset();
    fixture.detectChanges();
    expect(tiles()[0]).toBe('Prendas=3');
  });

  it('vista de tablas: mismos datos sin gráficos', async () => {
    const { fixture, el, cmp } = await render();
    cmp.view.set('tables');
    fixture.detectChanges();
    expect(el.querySelector('app-bar-list')).toBeNull();
    expect(el.querySelector('app-columns')).toBeNull();
    const first = el.querySelector('section tbody') as HTMLElement;
    expect(first.textContent).toContain('Camiseta');
    expect(first.textContent).toContain('67'); // 2 de 3
  });

  it('opciones de talla (con sistema) y de año salen de las prendas existentes', async () => {
    const { cmp } = await render();
    expect(cmp.sizeOptions()).toEqual([{ id: 30, label: 'M · Letras' }, { id: 32, label: '42 · Calzado' }]);
    expect(cmp.yearOptions()).toEqual([2026, 2024]);
  });

  it('exporta el detalle a CSV con la tabla que se ve', async () => {
    const { cmp } = await render();
    await cmp.exportCsv();
    expect(bridge['saveCsv']).toHaveBeenCalledWith(
      'estadisticas.csv',
      ['Tipo', 'Subtipo', 'Total', 'Utilizables', 'En mal estado'],
      [['Camiseta', '', 1, 0, 1], ['Camiseta', 'Polo', 1, 1, 0], ['Zapatos', 'Bota', 1, 1, 0]],
    );
    bridge['saveCsv'].mockRejectedValueOnce(new Error('fallo'));
    await cmp.exportCsv();
  });

  it('sin prendas muestra el aviso', async () => {
    const { el, tiles } = await render([]);
    expect(tiles()[0]).toBe('Prendas=0');
    expect(el.textContent).toContain('No hay prendas con estos filtros');
  });

  it('los filtros se abren en una hoja inferior', async () => {
    const { fixture, el } = await render();
    expect(el.querySelector('.sheet-panel')).toBeNull();
    (el.querySelector('.filters button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelectorAll('.sheet-panel select').length).toBe(8);
  });
});
