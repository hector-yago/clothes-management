import { TestBed } from '@angular/core/testing';
import { Api, TargetRow } from '../api';
import { LOOKUPS, stubMatchMedia } from '../testing';
import { TargetsPage } from './targets';

const row = (o: Partial<TargetRow>): TargetRow => ({
  id: 1, typeId: 1, typeName: 'Camiseta', subtypeId: null, subtypeName: null, desiredQty: 10, have: 8, unusable: 1, missing: 2, ...o,
});

type Internals = {
  form: { typeId: number | null; subtypeId: number | null; desiredQty: number | null };
  subtypes(): { id: number }[];
  add(): Promise<void>;
  setQty(r: TargetRow, q: number): Promise<void>;
  remove(r: TargetRow): Promise<void>;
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
    row({}),
    row({ id: 2, typeName: 'Calcetines', subtypeName: 'Tobilleros', desiredQty: 14, have: 10, missing: 4 }),
    row({ id: 3, typeName: 'Vaquero', desiredQty: 4, have: 5, missing: 0, unusable: 0 }),
  ];

  it('muestra los objetivos con su situación y la lista de compra', async () => {
    const { el } = await render(data);
    const pills = [...el.querySelectorAll('.pill')].map((p) => p.textContent?.trim());
    expect(pills).toEqual(['Casi', 'Faltan', 'Al día']);
    expect(el.textContent).toContain('Calcetines · Tobilleros');
    expect(el.textContent).toContain('Te faltan 6 prendas en 2 conceptos');
    expect(el.querySelectorAll('.card li').length).toBe(2);
  });

  it('sin objetivos o sin faltas muestra los avisos correspondientes', async () => {
    expect((await render([])).el.textContent).toContain('Aún no hay objetivos');
    TestBed.resetTestingModule();
    expect((await render([data[2]])).el.textContent).toContain('No te falta nada');
  });

  it('añadir: subtipos del tipo elegido, llamada a la API y formulario limpio', async () => {
    const { cmp } = await render([]);
    cmp.form.typeId = 1;
    expect(cmp.subtypes().map((s) => s.id)).toEqual([10]); // el 12 está desactivado y el 11 es de otro tipo
    cmp.form.subtypeId = 10;
    cmp.form.desiredQty = 5;
    await cmp.add();
    expect(bridge['addTarget']).toHaveBeenCalledWith({ typeId: 1, subtypeId: 10, desiredQty: 5 });
    expect(cmp.form).toEqual({ typeId: null, subtypeId: null, desiredQty: null });
    expect(bridge['listTargets']).toHaveBeenCalledTimes(2);
  });

  it('un error al añadir no limpia el formulario', async () => {
    const { cmp } = await render([]);
    cmp.form.typeId = 1;
    bridge['addTarget'].mockRejectedValueOnce(new Error("Error invoking remote method 'target:add': Error: Ya hay un objetivo para ese tipo y subtipo"));
    await cmp.add();
    expect(cmp.form.typeId).toBe(1);
  });

  it('editar la cantidad guarda y recarga, también si falla', async () => {
    const { cmp } = await render(data);
    await cmp.setQty(data[0], 12);
    expect(bridge['setTargetQty']).toHaveBeenCalledWith(1, 12);
    expect(bridge['listTargets']).toHaveBeenCalledTimes(2);
    bridge['setTargetQty'].mockRejectedValueOnce(new Error('«Cantidad» debe ser un entero entre 0 y 999'));
    await cmp.setQty(data[0], NaN);
    expect(bridge['listTargets']).toHaveBeenCalledTimes(3);
  });

  it('quitar pide confirmación', async () => {
    const { cmp } = await render(data);
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    await cmp.remove(data[0]);
    expect(bridge['removeTarget']).not.toHaveBeenCalled();
    await cmp.remove(data[0]);
    expect(bridge['removeTarget']).toHaveBeenCalledWith(1);
    expect(confirmSpy).toHaveBeenCalledTimes(2);
  });

  it('copiar y exportar', async () => {
    const { cmp } = await render(data);
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await cmp.copy();
    expect(writeText).toHaveBeenCalledWith('- Camiseta: 2\n- Calcetines · Tobilleros: 4');
    await cmp.exportCsv();
    expect(bridge['exportShoppingCsv']).toHaveBeenCalled();
    bridge['exportShoppingCsv'].mockResolvedValueOnce(null); // cancelado
    await cmp.exportCsv();
  });
});
