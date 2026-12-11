import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Api } from '../api';
import { pendingReview, today } from '../garment-utils';
import { LOOKUPS, stubMatchMedia, summary } from '../testing';
import { PendingPage } from './pending';

const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

describe('pendientes de revisar', () => {
  it('pendingReview: activa y sin revisión en más de 365 días', () => {
    const base = { status: 'ACTIVE' as const, acquiredOn: null, createdAt: '2020-01-01T00:00:00Z' };
    expect(pendingReview({ ...base, lastReviewOn: daysAgo(400) })).toBe(true);
    expect(pendingReview({ ...base, lastReviewOn: daysAgo(300) })).toBe(false);
    expect(pendingReview({ ...base, lastReviewOn: null })).toBe(true);
    expect(pendingReview({ ...base, status: 'DISCARDED', lastReviewOn: daysAgo(400) })).toBe(false);
    expect(today()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('la página lista solo las pendientes, las más antiguas primero', async () => {
    stubMatchMedia();
    const garments = [
      summary({ id: 1, typeName: 'Camiseta', subtypeName: 'Polo', lastReviewOn: daysAgo(10) }),
      summary({ id: 2, typeName: 'Zapatos', subtypeName: null, lastReviewOn: daysAgo(500) }),
      summary({ id: 3, typeName: 'Cinturón', subtypeName: null, lastReviewOn: daysAgo(800) }),
      summary({ id: 4, typeName: 'Baja', subtypeName: null, status: 'DISCARDED', lastReviewOn: daysAgo(900) }),
    ];
    const bridge = {
      about: async () => null,
      getSettings: async () => ({ theme: 'light' }),
      listCatalog: async (k: keyof typeof LOOKUPS) => LOOKUPS[k],
      listGarments: async () => garments,
      listTargets: async () => [],
    };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: Api, useValue: { available: true, bridge } }] });
    const fixture = TestBed.createComponent(PendingPage);
    await fixture.whenStable();
    fixture.detectChanges();
    const names = [...(fixture.nativeElement as HTMLElement).querySelectorAll('a.card b')].map((b) => b.textContent?.trim());
    expect(names).toEqual(['Cinturón', 'Zapatos']);
  });
});
