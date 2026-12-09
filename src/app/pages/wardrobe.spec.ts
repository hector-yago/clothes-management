import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Api } from '../api';
import { LOOKUPS, stubMatchMedia, summary } from '../testing';
import { WardrobePage } from './wardrobe';

describe('WardrobePage', () => {
  const garments = [
    summary({ id: 1, typeId: 1, typeName: 'Camiseta', subtypeName: 'Polo', lastReviewOn: '2026-11-01' }),
    summary({ id: 2, typeId: 2, typeName: 'Zapatos', subtypeName: 'Bota', conditionId: 41, conditionName: 'Malo', conditionUsable: false, lastReviewOn: '2026-11-01' }),
    summary({ id: 3, typeId: 1, typeName: 'Camiseta', subtypeName: null, lastReviewOn: '2024-01-01', primaryColorName: 'Blanco', primaryColorId: 21 }),
    summary({ id: 4, status: 'DISCARDED', discardedOn: '2026-10-10', typeName: 'Vaquero', subtypeName: null }),
  ];

  async function render() {
    stubMatchMedia();
    const bridge = {
      about: async () => null,
      getSettings: async () => ({ theme: 'light' }),
      listCatalog: async (k: keyof typeof LOOKUPS) => LOOKUPS[k],
      listGarments: vi.fn(async () => garments),
    };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: Api, useValue: { available: true, bridge } }] });
    const fixture = TestBed.createComponent(WardrobePage);
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const cards = () => [...el.querySelectorAll('a.card b')].map((b) => b.textContent?.trim());
    return { fixture, el, cards, cmp: fixture.componentInstance as unknown as Record<string, { set(v: unknown): void }> };
  }

  it('por defecto muestra solo las activas y cuenta alertas', async () => {
    const { el, cards } = await render();
    expect(cards()).toEqual(['Camiseta · Polo', 'Zapatos · Bota', 'Camiseta']);
    expect(el.textContent).toContain('Mal estado (1)');
    expect(el.textContent).toContain('Sin revisar > 6 meses (1)');
    expect(el.textContent).toContain('(3 de 4)');
  });

  it('filtra por tipo, situación, mal estado y búsqueda', async () => {
    const { fixture, cards, cmp } = await render();
    cmp['typeId'].set(1);
    fixture.detectChanges();
    expect(cards()).toEqual(['Camiseta · Polo', 'Camiseta']);
    cmp['typeId'].set(null);
    cmp['status'].set('DISCARDED');
    fixture.detectChanges();
    expect(cards()).toEqual(['Vaquero']);
    cmp['status'].set('ACTIVE');
    cmp['onlyBad'].set(true);
    fixture.detectChanges();
    expect(cards()).toEqual(['Zapatos · Bota']);
    cmp['onlyBad'].set(false);
    cmp['onlyDue'].set(true);
    fixture.detectChanges();
    expect(cards()).toEqual(['Camiseta']);
    cmp['onlyDue'].set(false);
    cmp['q'].set('blanco');
    fixture.detectChanges();
    expect(cards()).toEqual(['Camiseta']);
  });

  it('muestra un aviso cuando no hay resultados', async () => {
    const { fixture, el, cmp } = await render();
    cmp['q'].set('zzz');
    fixture.detectChanges();
    expect(el.textContent).toContain('No hay prendas con estos filtros');
  });

  it('los filtros viven en una hoja inferior y hay botón flotante de alta', async () => {
    const { fixture, el, cmp } = await render();
    expect(el.querySelector('.sheet')).toBeNull();
    expect(el.querySelector('a.fab')?.getAttribute('href')).toBe('/armario/nueva');
    (el.querySelector('.search button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('.sheet')).not.toBeNull();
    cmp['typeId'].set(1);
    fixture.detectChanges();
    expect(el.querySelector('.search button')?.textContent).toContain('Filtros (1)');
    expect(el.querySelector('.sheet .btn.pri')?.textContent).toContain('Ver 2 prendas');
  });
});
