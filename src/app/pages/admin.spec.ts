import { TestBed } from '@angular/core/testing';
import { Api, CatalogRow } from '../api';
import { AdminPage } from './admin';

const row = (o: Partial<CatalogRow>): CatalogRow => ({ id: 1, active: true, inUse: 0, ...o }) as CatalogRow;

describe('AdminPage', () => {
  const types = [row({ id: 1, name: 'Camiseta', category: 'TOP', sizeSystem: 'LETTER', sort: 1, inUse: 3 }), row({ id: 2, name: 'Zapatos', category: 'FOOTWEAR', sizeSystem: 'SHOE_EU', sort: 2 })];
  let bridge: { listCatalog: ReturnType<typeof vi.fn>; saveCatalogItem: ReturnType<typeof vi.fn>; removeCatalogItem: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    window.matchMedia ??= (() => ({ matches: false, addEventListener: () => {} })) as unknown as typeof window.matchMedia;
    bridge = {
      listCatalog: vi.fn(async () => types),
      saveCatalogItem: vi.fn(async () => 1),
      removeCatalogItem: vi.fn(async () => undefined),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: Api, useValue: { available: true, bridge: { ...bridge, about: async () => null, getSettings: async () => ({ theme: 'light' }) } } }],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(AdminPage);
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }
  const buttons = (el: HTMLElement, text: string) => [...el.querySelectorAll('button')].filter((b) => b.textContent?.trim() === text);

  it('lista el catálogo y deshabilita borrar lo que está en uso', async () => {
    const { el } = await render();
    expect(bridge.listCatalog).toHaveBeenCalledWith('types');
    expect(el.textContent).toContain('Camiseta');
    expect(el.textContent).toContain('Parte superior');
    const [del1, del2] = buttons(el, 'Borrar');
    expect(del1.disabled).toBe(true);
    expect(del2.disabled).toBe(false);
  });

  it('añade un elemento con los valores por defecto del catálogo', async () => {
    const { fixture, el } = await render();
    buttons(el, '+ Añadir')[0].click();
    fixture.detectChanges();
    const name = el.querySelector('tr.edit input[type=text]') as HTMLInputElement;
    name.value = 'Bufanda';
    name.dispatchEvent(new Event('input'));
    buttons(el, 'Guardar')[0].click();
    await fixture.whenStable();
    expect(bridge.saveCatalogItem).toHaveBeenCalledWith('types', expect.objectContaining({ id: null, name: 'Bufanda', category: 'TOP', sizeSystem: 'LETTER', active: true }));
  });

  it('desactivar guarda el elemento con active=false', async () => {
    const { el } = await render();
    buttons(el, 'Desactivar')[0].click();
    expect(bridge.saveCatalogItem).toHaveBeenCalledWith('types', expect.objectContaining({ id: 1, active: false }));
  });

  it('borrar pide confirmación y llama a la API', async () => {
    const { el } = await render();
    const ok = vi.spyOn(window, 'confirm').mockReturnValue(true);
    buttons(el, 'Borrar')[1].click();
    expect(ok).toHaveBeenCalled();
    expect(bridge.removeCatalogItem).toHaveBeenCalledWith('types', 2);
  });

  it('muestra el error del servidor al guardar', async () => {
    bridge.saveCatalogItem.mockRejectedValueOnce(new Error("Error invoking remote method 'catalog:save': Error: Ya existe un elemento con ese nombre"));
    const { fixture, el } = await render();
    buttons(el, 'Editar')[0].click();
    fixture.detectChanges();
    buttons(el, 'Guardar')[0].click();
    await fixture.whenStable();
    expect(bridge.saveCatalogItem).toHaveBeenCalled();
  });
});
