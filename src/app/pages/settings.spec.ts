import { TestBed } from '@angular/core/testing';
import { Api } from '../api';
import { Store } from '../store';
import { stubMatchMedia } from '../testing';
import { SettingsPage } from './settings';

type Internals = { createBackup(): Promise<void>; exportForPwa(): Promise<void>; restoreBackup(): Promise<void>; setTheme(t: string): Promise<void>; lastBackup(): string };

describe('SettingsPage', () => {
  let bridge: Record<string, ReturnType<typeof vi.fn>>;
  let about: { appVersion: string; schemaVersion: number; dataPath: string; lastBackupAt: string | null };

  async function render() {
    stubMatchMedia();
    bridge = {
      about: vi.fn(async () => about),
      getSettings: vi.fn(async () => ({ theme: 'light' })),
      storageStatus: vi.fn(async () => ({ persisted: true, usage: 1048576, quota: 104857600, nearLimit: false })),
      listCatalog: vi.fn(async () => []),
      setSettings: vi.fn(async (p: object) => ({ theme: 'dark', ...p })),
      createBackup: vi.fn(async () => ({ path: 'x.zip', photos: 4, bytes: 3 * 1024 * 1024, createdAt: '2026-11-10T10:00:00.000Z' })),
      exportForPwa: vi.fn(async () => ({ path: 'e.zip', photos: 6, bytes: 2 * 1024 * 1024, createdAt: '2026-12-09T10:00:00.000Z' })),
      restoreBackup: vi.fn(async () => ({ photos: 2, createdAt: '2026-11-01T10:00:00.000Z', safetyCopy: 'b.zip' })),
    };
    TestBed.configureTestingModule({ providers: [{ provide: Api, useValue: { available: true, bridge } }] });
    const fixture = TestBed.createComponent(SettingsPage);
    await fixture.whenStable();
    fixture.detectChanges();
    const store = TestBed.inject(Store);
    return { fixture, el: fixture.nativeElement as HTMLElement, store, cmp: fixture.componentInstance as unknown as Internals };
  }

  beforeEach(() => {
    about = { appVersion: '1.2.3', schemaVersion: 2, dataPath: 'C:\\datos', lastBackupAt: null };
  });

  it('muestra versión, esquema y carpeta de datos', async () => {
    const { el } = await render();
    expect(el.textContent).toContain('1.2.3');
    expect(el.textContent).toContain('C:\\datos');
    expect(el.textContent).toContain('Todavía no has hecho ninguna copia');
  });

  it('muestra la fecha de la última copia', async () => {
    about.lastBackupAt = '2026-11-10T10:00:00.000Z';
    const { el, cmp } = await render();
    expect(el.textContent).toContain('Última copia:');
    expect(cmp.lastBackup()).not.toBe('—');
  });

  it('una fecha ilegible se muestra como «—»', async () => {
    about.lastBackupAt = 'basura';
    const { cmp } = await render();
    expect(cmp.lastBackup()).toBe('—');
  });

  it('cambiar el tema guarda el ajuste', async () => {
    const { cmp, store } = await render();
    await cmp.setTheme('dark');
    expect(bridge['setSettings']).toHaveBeenCalledWith({ theme: 'dark' });
    expect(store.settings().theme).toBe('dark');
  });

  it('crear copia: avisa con el resumen y refresca la fecha; cancelar no hace nada', async () => {
    const { cmp, store } = await render();
    await cmp.createBackup();
    expect(store.message()?.text).toBe('Copia guardada: 4 ficheros de fotos, 3 MB.');
    expect(bridge['about']).toHaveBeenCalledTimes(2);
    bridge['createBackup'].mockResolvedValueOnce(null);
    store.message.set(null);
    await cmp.createBackup();
    expect(store.message()).toBeNull();
  });

  it('exportar para la versión móvil: avisa con el resumen; cancelar no hace nada', async () => {
    const { cmp, store } = await render();
    await cmp.exportForPwa();
    expect(store.message()?.text).toBe('Exportación guardada: 6 ficheros de fotos, 2 MB.');
    bridge['exportForPwa'].mockResolvedValueOnce(null);
    store.message.set(null);
    await cmp.exportForPwa();
    expect(store.message()).toBeNull();
  });

  it('restaurar: avisa; cancelar no hace nada; los errores se muestran', async () => {
    const { cmp, store } = await render();
    await cmp.restoreBackup();
    expect(store.message()?.text).toContain('Copia restaurada');
    bridge['restoreBackup'].mockResolvedValueOnce(null);
    store.message.set(null);
    await cmp.restoreBackup();
    expect(store.message()).toBeNull();
    bridge['restoreBackup'].mockRejectedValueOnce(new Error("Error invoking remote method 'backup:restore': Error: El fichero no es una copia de seguridad de Armario"));
    await cmp.restoreBackup();
    expect(store.message()).toEqual({ text: 'El fichero no es una copia de seguridad de Armario', error: true });
  });

  it('los botones se deshabilitan mientras trabaja', async () => {
    const { fixture, el, cmp } = await render();
    let release!: () => void;
    bridge['createBackup'].mockImplementationOnce(() => new Promise((r) => (release = () => r(null))));
    const p = cmp.createBackup();
    fixture.detectChanges();
    expect([...el.querySelectorAll('.card button')].every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
    release();
    await p;
    fixture.detectChanges();
    expect([...el.querySelectorAll('.card button')].every((b) => !(b as HTMLButtonElement).disabled)).toBe(true);
  });
});

describe('SettingsPage: almacenamiento', () => {
  async function renderWith(status: object | null) {
    stubMatchMedia();
    const bridge = {
      about: vi.fn(async () => ({ appVersion: '1', schemaVersion: 2, dataPath: 'x', lastBackupAt: null })),
      getSettings: vi.fn(async () => ({ theme: 'light' })),
      storageStatus: vi.fn(async () => status),
      listCatalog: vi.fn(async () => []),
    };
    TestBed.configureTestingModule({ providers: [{ provide: Api, useValue: { available: true, bridge } }] });
    const fixture = TestBed.createComponent(SettingsPage);
    await fixture.whenStable();
    fixture.detectChanges();
    return { el: fixture.nativeElement as HTMLElement, bridge };
  }

  it('muestra protección, espacio y pide persistir al arrancar', async () => {
    const { el, bridge } = await renderWith({ persisted: true, usage: 5 * 1048576, quota: 100 * 1048576, nearLimit: false });
    const text = el.querySelector('[data-testid="storage"]')!.textContent!;
    expect(text).toContain('Protegido');
    expect(text).toContain('5 MB de 100 MB (5 %)');
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(bridge.storageStatus).toHaveBeenCalledWith(true);
  });

  it('avisa cuando queda poco espacio y cuando no está protegido', async () => {
    const { el } = await renderWith({ persisted: false, usage: 90, quota: 100, nearLimit: true });
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Queda poco espacio');
    expect(el.textContent).toContain('Sin proteger');
  });

  it('sin datos del navegador lo dice sin romper', async () => {
    const { el } = await renderWith({ persisted: null, usage: null, quota: null, nearLimit: false });
    expect(el.textContent).toContain('No se puede comprobar');
    expect(el.textContent).toContain('Desconocido');
  });

  it('sin cuota muestra solo el uso', async () => {
    const { el } = await renderWith({ persisted: true, usage: 2097152, quota: null, nearLimit: false });
    expect(el.querySelector('[data-testid="storage"]')!.textContent).toContain('2 MB');
  });
});
