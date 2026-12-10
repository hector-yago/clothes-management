import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Api } from '../api';
import { LOOKUPS, stubMatchMedia, summary } from '../testing';
import { WardrobePage } from './wardrobe';

describe('WardrobePage', () => {
  const garments = [
    summary({ id: 1, typeId: 1, typeName: 'Camiseta', subtypeName: 'Polo', conditionRank: 3, lastReviewOn: '2026-11-01' }),
    summary({ id: 2, typeId: 2, typeName: 'Zapatos', subtypeName: 'Bota', conditionId: 41, conditionName: 'Malo', conditionUsable: false, lastReviewOn: '2026-11-01' }),
    summary({ id: 3, typeId: 1, typeName: 'Camiseta', subtypeName: null, conditionRank: 1, lastReviewOn: '2024-01-01', primaryColorName: 'Blanco', primaryColorId: 21 }),
    summary({ id: 4, typeId: 1, status: 'DISCARDED', discardedOn: '2026-10-10', typeName: 'Camiseta', subtypeName: null }),
  ];

  async function render(inputs: { cat?: string; tipo?: string } = {}) {
    stubMatchMedia();
    const types = LOOKUPS.types.map((t) => ({ ...t, category: t['id'] === 2 ? 'FOOTWEAR' : 'TOP' }));
    const bridge = {
      about: async () => null,
      getSettings: async () => ({ theme: 'light' }),
      listCatalog: async (k: keyof typeof LOOKUPS) => (k === 'types' ? types : LOOKUPS[k]),
      listGarments: vi.fn(async () => garments),
      listTargets: async () => [
        { id: 1, typeId: 1, typeName: 'Camiseta', subtypeId: null, subtypeName: null, desiredQty: 2, have: 2, unusable: 0, missing: 0, colors: [] },
        { id: 2, typeId: 1, typeName: 'Camiseta', subtypeId: 10, subtypeName: 'Polo', desiredQty: 1, have: 1, unusable: 0, missing: 0, colors: [{ colorId: 99, name: 'Verde', hex: '#0a0', covered: false }] },
      ],
    };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: Api, useValue: { available: true, bridge } }] });
    const fixture = TestBed.createComponent(WardrobePage);
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const cards = () => [...el.querySelectorAll('a.card:not(.missing) b')].map((b) => b.textContent?.trim());
    const tiles = () => [...el.querySelectorAll('a.cat')].map((a) => ['.lbl', '.sum'].map((c) => a.querySelector(c)?.textContent?.trim()).join(' '));
    return { fixture, el, cards, tiles, cmp: fixture.componentInstance as unknown as Record<string, { set(v: unknown): void }> };
  }

  it('la primera pantalla son las categorías con su número de prendas activas', async () => {
    const { el, tiles } = await render();
    expect(el.querySelector('h2')?.textContent).toBe('Mi armario (3)');
    expect(tiles()).toContain('Parte de arriba 2 prendas');
    expect(tiles()).toContain('Calzado 1 prenda');
    expect(el.querySelector('a.fab')).toBeNull();
    expect(el.querySelector('a.pending')?.getAttribute('href')).toBe('/armario/pendientes');
  });

  it('dentro de una categoría salen sus tipos', async () => {
    const { el, tiles } = await render({ cat: 'TOP' });
    expect(tiles()).toEqual(['Camiseta 2 prendas', 'Cinturón 0 prendas']);
    const badges = [...el.querySelectorAll('a.cat .tgt')].map((b) => b.textContent?.trim());
    expect(badges).toEqual(['◎ 3']);
  });

  it('dentro de un tipo salen sus prendas activas', async () => {
    const { el, cards } = await render({ cat: 'TOP', tipo: '1' });
    expect(cards()).toEqual(['Camiseta · Polo', 'Camiseta']);
    expect(el.textContent).not.toContain('Sin revisar (');
    expect(el.textContent).not.toContain('Mal estado (');
    expect(el.textContent).toContain('(2 de 3)');
    expect(el.textContent).toContain('Revisada 01/11/2026');
    expect(el.textContent).toContain('Revisada 01/01/2024');
  });

  it('ordena por estado y filtra por búsqueda', async () => {
    const { fixture, cards, cmp } = await render({ cat: 'TOP', tipo: '1' });
    expect(cards()).toEqual(['Camiseta · Polo', 'Camiseta']);
    cmp['sort'].set('best');
    fixture.detectChanges();
    expect(cards()).toEqual(['Camiseta', 'Camiseta · Polo']);
    cmp['sort'].set('worst');
    fixture.detectChanges();
    expect(cards()).toEqual(['Camiseta · Polo', 'Camiseta']);
    cmp['sort'].set('recent');
    cmp['q'].set('blanco');
    fixture.detectChanges();
    expect(cards()).toEqual(['Camiseta']);
  });

  it('muestra un aviso cuando no hay resultados', async () => {
    const { fixture, el, cmp } = await render({ cat: 'TOP', tipo: '1' });
    cmp['q'].set('zzz');
    fixture.detectChanges();
    expect(el.textContent).toContain('No hay prendas con estos filtros');
  });

  it('los filtros viven en una hoja inferior y el botón flotante da de alta con el tipo', async () => {
    const { fixture, el, cmp } = await render({ cat: 'TOP', tipo: '1' });
    expect(el.querySelector('.sheet')).toBeNull();
    expect(el.querySelector('a.fab')?.getAttribute('href')).toBe('/armario/nueva?tipo=1');
    (el.querySelector('.search button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('.sheet')).not.toBeNull();
    cmp['colorId'].set(21);
    fixture.detectChanges();
    expect(el.querySelector('.search button')?.textContent).toContain('Filtros (1)');
    expect(el.querySelector('.sheet .btn.pri')?.textContent).toContain('Ver 1 prendas');
  });

  it('marca qué prendas son necesarias y muestra lo que falta con el alta prerrellenada', async () => {
    const { el } = await render({ cat: 'TOP', tipo: '1' });
    expect([...el.querySelectorAll('a.card:not(.missing) .tag')].map((t) => t.textContent?.trim())).toEqual(['Necesaria', 'Necesaria']);
    const missing = el.querySelector('a.card.missing');
    expect(missing?.textContent).toContain('Camiseta · Polo');
    expect(missing?.textContent).toContain('Verde');
    expect(missing?.getAttribute('href')).toBe('/armario/nueva?tipo=1&subtipo=10&color=99');
  });

  it('ordena las necesarias primero, separa las no necesarias y muestra la fecha de adquisición', async () => {
    const extra = [
      summary({ id: 5, typeId: 1, typeName: 'Camiseta', subtypeId: null, conditionRank: 4, acquiredOn: '2025-03-07' }),
      summary({ id: 6, typeId: 1, typeName: 'Camiseta', subtypeId: null, conditionRank: 4, acquiredOn: '2025-03-08' }),
    ];
    garments.push(...extra);
    try {
      const { el } = await render({ cat: 'TOP', tipo: '1' });
      const tags = [...el.querySelectorAll('a.card:not(.missing) .tag')].map((t) => t.textContent?.trim());
      expect(tags).toEqual([...tags].sort((x, y) => (x === 'Necesaria' ? 0 : 1) - (y === 'Necesaria' ? 0 : 1)));
      expect(tags).toContain('No necesaria');
      expect(el.querySelectorAll('.split-h').length).toBe(1);
      const kinds = [...el.querySelectorAll('.grid > .split-h, .grid > a.card:not(.missing)')].map((n) => (n.classList.contains('split-h') ? '|' : n.querySelector('.tag')?.textContent?.trim()));
      expect(kinds.indexOf('|')).toBe(kinds.indexOf('No necesaria') - 1);
      expect(el.textContent).toContain('Adquirida 07/03/2025');
    } finally {
      garments.splice(garments.length - extra.length, extra.length);
    }
  });
});