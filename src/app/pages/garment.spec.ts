import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Api, GarmentDetail } from '../api';
import { LOOKUPS, detail, stubMatchMedia } from '../testing';
import { Store } from '../store';
import { GarmentPage } from './garment';

type Internals = {
  model: Record<string, unknown>;
  discard: { discardedOn: string; reasonId: number | null };
  review: { reviewedOn: string; conditionId: number | null; notes: string | null };
  onTypeChange(): void;
  subtypes(): { id: number }[];
  sizes(): { id: number }[];
  toggleSeason(id: number, on: boolean): void;
  save(): Promise<void>;
  addReview(): Promise<void>;
  confirmDiscard(): Promise<void>;
  pickPhoto(): Promise<void>;
};

describe('GarmentPage', () => {
  let bridge: Record<string, ReturnType<typeof vi.fn>>;
  let router: Router;

  async function render(existing?: GarmentDetail) {
    stubMatchMedia();
    bridge = {
      about: vi.fn(async () => null),
      getSettings: vi.fn(async () => ({ theme: 'light' })),
      storageStatus: vi.fn(async () => ({ persisted: true, usage: 1048576, quota: 104857600, nearLimit: false })),
      listCatalog: vi.fn(async (k: keyof typeof LOOKUPS) => LOOKUPS[k]),
      getGarment: vi.fn(async () => existing),
      saveGarment: vi.fn(async () => 7),
      addReview: vi.fn(async () => undefined),
      removeReview: vi.fn(async () => undefined),
      discardGarment: vi.fn(async () => undefined),
      reactivateGarment: vi.fn(async () => undefined),
      pickPhoto: vi.fn(async () => 'foto-pendiente-1'),
      previewPhoto: vi.fn(async () => 'data:image/jpeg;base64,AAAA'),
      setPhoto: vi.fn(async () => 'x.jpg'),
      removePhoto: vi.fn(async () => undefined),
      getPhoto: vi.fn(async () => 'data:image/jpeg;base64,AAAA'),
    };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: Api, useValue: { available: true, bridge } }] });
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(GarmentPage);
    if (existing) fixture.componentRef.setInput('id', String(existing.id));
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement, cmp: fixture.componentInstance as unknown as Internals };
  }

  it('desplegables dependientes: subtipo y talla según el tipo', async () => {
    const { cmp } = await render();
    cmp.model['typeId'] = 1;
    cmp.onTypeChange();
    expect(cmp.subtypes().map((s) => s.id)).toEqual([10]); // 12 está desactivado, 11 es de otro tipo
    expect(cmp.sizes().map((s) => s.id)).toEqual([30, 31]);
    cmp.model['subtypeId'] = 10;
    cmp.model['sizeId'] = 31;
    cmp.model['typeId'] = 2;
    cmp.onTypeChange();
    expect(cmp.model['subtypeId']).toBeNull(); // el subtipo del tipo anterior se descarta
    expect(cmp.sizes().map((s) => s.id)).toEqual([32]);
    expect(cmp.model['sizeId']).toBe(32); // la talla L ya no vale; solo hay una opción y se elige sola
    cmp.model['typeId'] = 3;
    cmp.onTypeChange();
    expect(cmp.model['sizeId']).toBe(33); // talla única
    cmp.model['sizeId'] = null;
    cmp.model['typeId'] = 1;
    cmp.onTypeChange();
    expect(cmp.model['sizeId']).toBeNull(); // varias opciones: se deja elegir
  });

  it('prenda nueva: guarda, aplica la foto pendiente y abre la ficha', async () => {
    const { fixture, el, cmp } = await render();
    expect(el.textContent).toContain('Nueva prenda');
    expect(el.textContent).toContain('Guarda la prenda para poder añadir revisiones');
    await cmp.pickPhoto();
    fixture.detectChanges();
    expect(bridge['previewPhoto']).toHaveBeenCalledWith('foto-pendiente-1');
    expect(bridge['setPhoto']).not.toHaveBeenCalled();
    Object.assign(cmp.model, { typeId: 1, primaryColorId: 20, conditionId: 40 });
    cmp.toggleSeason(60, true);
    cmp.toggleSeason(61, true);
    cmp.toggleSeason(61, false);
    await cmp.save();
    expect(bridge['saveGarment']).toHaveBeenCalledWith(expect.objectContaining({ id: null, typeId: 1, seasonIds: [60] }));
    expect(bridge['setPhoto']).toHaveBeenCalledWith(7, 'foto-pendiente-1');
    expect(router.navigate).toHaveBeenCalledWith(['/armario', 7]);
  });

  it('muestra los errores del servidor sin navegar', async () => {
    const { cmp } = await render();
    bridge['saveGarment'].mockRejectedValueOnce(new Error("Error invoking remote method 'garment:save': Error: Falta «Tipo»"));
    await cmp.save();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('prenda existente: carga el formulario y las revisiones; añadir revisión refresca sin perder cambios', async () => {
    const d = detail({ id: 5, reviews: [{ id: 1, reviewedOn: '2026-09-01', conditionId: 40, conditionName: 'Bueno', notes: 'ok' }] });
    const { fixture, el, cmp } = await render(d);
    expect(bridge['getGarment']).toHaveBeenCalledWith(5);
    expect(el.textContent).toContain('Camiseta · Polo');
    expect(el.textContent).toContain('2026-09-01');
    expect(cmp.model['typeId']).toBe(1);
    cmp.model['notes'] = 'cambio sin guardar';
    cmp.review.conditionId = 41;
    bridge['getGarment'].mockResolvedValueOnce({ ...d, conditionId: 41 });
    await cmp.addReview();
    fixture.detectChanges();
    expect(bridge['addReview']).toHaveBeenCalledWith(5, expect.objectContaining({ conditionId: 41 }));
    expect(cmp.model['conditionId']).toBe(41);
    expect(cmp.model['notes']).toBe('cambio sin guardar');
  });

  it('reactivar, borrar revisión y quitar foto llaman a la API y recargan', async () => {
    const d = detail({ id: 5, photoPath: 'f.jpg', reviews: [{ id: 9, reviewedOn: '2026-09-01', conditionId: 40, conditionName: 'Bueno', notes: null }] });
    const { cmp } = await render(d);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const c = cmp as unknown as { removeReview(id: number): Promise<void>; removePhoto(): Promise<void>; reactivate(): Promise<void> };
    await c.removeReview(9);
    expect(bridge['removeReview']).toHaveBeenCalledWith(9);
    await c.removePhoto();
    expect(bridge['removePhoto']).toHaveBeenCalledWith(5);
    await c.reactivate();
    expect(bridge['reactivateGarment']).toHaveBeenCalledWith(5);
    expect(bridge['getGarment']).toHaveBeenCalledTimes(4);
  });

  it('quitar la foto pendiente de una prenda nueva no llama a la API', async () => {
    const { fixture, cmp } = await render();
    await cmp.pickPhoto();
    await (cmp as unknown as { removePhoto(): Promise<void> }).removePhoto();
    fixture.detectChanges();
    expect(bridge['removePhoto']).not.toHaveBeenCalled();
    await cmp.save();
    expect(bridge['setPhoto']).not.toHaveBeenCalled();
  });

  it('«Todo el año» marca todas las temporadas y es coherente con las estaciones', async () => {
    const { cmp } = await render();
    const store = TestBed.inject(Store);
    const mk = (id: number, name: string) => ({ ...LOOKUPS.seasons[0], id, name });
    store.lookups.update((l) => ({ ...l, seasons: [mk(1, 'Primavera'), mk(2, 'Verano'), mk(3, 'Otoño'), mk(4, 'Invierno'), mk(5, 'Todo el año')] }));
    const ids = () => [...(cmp.model['seasonIds'] as number[])].sort();
    cmp.toggleSeason(5, true);
    expect(ids()).toEqual([1, 2, 3, 4, 5]);
    cmp.toggleSeason(1, false); // quitar una estación desmarca «Todo el año»
    expect(ids()).toEqual([2, 3, 4]);
    cmp.toggleSeason(1, true); // completar las cuatro lo marca
    expect(ids()).toEqual([1, 2, 3, 4, 5]);
    cmp.toggleSeason(5, false);
    expect(ids()).toEqual([]);
  });

  it('«Dar de baja…» abre un modal y Cancelar lo cierra', async () => {
    const { fixture, el } = await render(detail({ id: 5 }));
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    const open = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Dar de baja')) as HTMLButtonElement;
    open.click();
    fixture.detectChanges();
    expect(el.querySelector('[role="dialog"][aria-modal="true"]')).not.toBeNull();
    expect(el.querySelector('.scrim')).not.toBeNull();
    (el.querySelector('.scrim') as HTMLElement).click();
    fixture.detectChanges();
    expect(el.querySelector('[role="dialog"]')).toBeNull();
  });

  it('baja: pide motivo y recarga como prenda de baja', async () => {
    const d = detail({ id: 5 });
    const { fixture, el, cmp } = await render(d);
    cmp.discard.reasonId = 50;
    bridge['getGarment'].mockResolvedValueOnce({ ...d, status: 'DISCARDED', discardedOn: '2026-11-10', disposalReasonName: 'Desgaste' });
    await cmp.confirmDiscard();
    fixture.detectChanges();
    expect(bridge['discardGarment']).toHaveBeenCalledWith(5, expect.objectContaining({ reasonId: 50 }));
    expect(el.querySelector('.tag')?.textContent).toContain('De baja');
    expect(el.textContent).toContain('Reactivar');
    expect(el.textContent).not.toContain('+ Revisión');
    expect((el.querySelector('fieldset') as HTMLFieldSetElement).disabled).toBe(true);
  });
});
