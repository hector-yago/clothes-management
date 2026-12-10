import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Api } from '../api';
import { LOOKUPS, stubMatchMedia, summary } from '../testing';
import { DiscardPage } from './discard';

describe('prendas a deshechar', () => {
  it('lista las activas con 2 estrellas o menos, las peores primero', async () => {
    stubMatchMedia();
    const garments = [
      summary({ id: 1, typeName: 'Bueno', subtypeName: null, conditionRank: 1 }),
      summary({ id: 2, typeName: 'DosEstrellas', subtypeName: null, conditionRank: 4 }),
      summary({ id: 3, typeName: 'UnaEstrella', subtypeName: null, conditionRank: 5 }),
      summary({ id: 4, typeName: 'Baja', subtypeName: null, conditionRank: 5, status: 'DISCARDED' }),
    ];
    const bridge = {
      about: async () => null,
      getSettings: async () => ({ theme: 'light' }),
      listCatalog: async (k: keyof typeof LOOKUPS) => LOOKUPS[k],
      listGarments: async () => garments,
    };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: Api, useValue: { available: true, bridge } }] });
    const fixture = TestBed.createComponent(DiscardPage);
    await fixture.whenStable();
    fixture.detectChanges();
    const names = [...(fixture.nativeElement as HTMLElement).querySelectorAll('a.card b')].map((b) => b.textContent?.trim());
    expect(names).toEqual(['UnaEstrella', 'DosEstrellas']);
  });
});
