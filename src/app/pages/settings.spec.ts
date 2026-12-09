import { TestBed } from '@angular/core/testing';
import { Api } from '../api';
import { Store } from '../store';
import { stubMatchMedia } from '../testing';
import { SettingsPage } from './settings';

type Internals = { createBackup(): Promise<void>; chooseBackup(): Promise<void>; cancelRestore(): void; restoreBackup(): Promise<void>; setTheme(t: string): Promise<void>; lastBackup(): string };

describe('SettingsPage', () => {
  let bridge: Record<string, ReturnType<typeof vi.fn>>;
  let about: { appVersion: string; schemaVersion: number; dataPath: string; lastBackupAt: string | null; garments: number };

  async function render() {
    stubMatchMedia();
    bridge = {
      about: vi.fn(async () => about),
      getSettings: vi.fn(async () => ({ theme: 'light' })),
      storageStatus: vi.fn(async () => ({ persisted: true, usage: 1048576, quota: 104857600, nearLimit: false })),
      listCatalog: vi.fn(async () => []),
      setSettings: vi.fn(async (p: object) => ({ theme: 'dark', ...p })),
      createBackup: vi.fn(async () => ({ path: 'x.zip', photos: 4, bytes: 3 * 1024 * 1024, createdAt: '2026-11-10T10:00:00.000Z', delivery: 'shared' })),
      chooseBackup: vi.fn(async () => ({ source: 'desktop', createdAt: '2026-11-01T10:00:00.000Z', garments: 12, photos: 3, appVersion: '0.1.1' })),
      cancelBackup: vi.fn(),
      restoreBackup: vi.fn(async () => ({ photos: 2, createdAt: '2026-11-01T10:00:00.000Z', safetyCopy: 'b', skippedPhotos: 0 })),
    };
    TestBed.configureTestingModule({ providers: [{ provide: Api, useValue: { available: true, bridge } }] });
    const fixture = TestBed.createComponent(SettingsPage);
    await fixture.whenStable();
    fixture.detectChanges();
    const store = TestBed.inject(Store);
    return { fixture, el: fixture.nativeElement as HTMLElement, store, cmp: fixture.componentInstance as unknown as Internals };
  }

  beforeEach(() => {
    about = { appVersion: '1.2.3', schemaVersion: 2, dataPath: 'Este dispositivo', lastBackupAt: null, garments: 0 };
  });

  it('muestra versión, esquema y carpeta de datos', async () => {
    const { el } = await render();
    expect(el.textContent).toContain('1.2.3');
    expect(el.textContent).toContain('Este dispositivo');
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
    expect(store.message()?.text).toBe('Copia compartida: 4 fotos, 3 MB.');
    expect(bridge['about']).toHaveBeenCalledTimes(2);
    bridge['createBackup'].mockResolvedValueOnce(null);
    store.message.set(null);
    await cmp.createBackup();
    expect(store.message()).toBeNull();
  });

  it('importar: muestra el resumen, pide confirmar y solo entonces restaura', async () => {
    const { fixture, el, cmp, store } = await render();
    await cmp.chooseBackup();
    fixture.detectChanges();
    const box = el.querySelector('[data-testid="restore-preview"]')!;
    expect(box.textContent).toContain('versión de escritorio');
    expect(box.textContent).toContain('12 prendas, 3 fotos');
    expect(bridge['restoreBackup']).not.toHaveBeenCalled();
    await cmp.restoreBackup();
    fixture.detectChanges();
    expect(store.message()?.text).toBe('Datos restaurados (2 fotos).');
    expect(el.querySelector('[data-testid="restore-preview"]')).toBeNull();
  });

  it('cancelar la importación descarta la copia elegida; elegir y cancelar el selector no muestra nada', async () => {
    const { fixture, el, cmp } = await render();
    await cmp.chooseBackup();
    cmp.cancelRestore();
    fixture.detectChanges();
    expect(bridge['cancelBackup']).toHaveBeenCalled();
    expect(el.querySelector('[data-testid="restore-preview"]')).toBeNull();
    bridge['chooseBackup'].mockResolvedValueOnce(null);
    await cmp.chooseBackup();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="restore-preview"]')).toBeNull();
  });

  it('informa de las fotos que no se pudieron importar y muestra los errores', async () => {
    const { cmp, store } = await render();
    bridge['restoreBackup'].mockResolvedValueOnce({ photos: 2, createdAt: '', safetyCopy: 'b', skippedPhotos: 1 });
    await cmp.restoreBackup();
    expect(store.message()?.text).toBe('Datos restaurados (2 fotos, 1 sin poder importar).');
    bridge['chooseBackup'].mockRejectedValueOnce(new Error('El fichero no es una copia de seguridad de Armario'));
    await cmp.chooseBackup();
    expect(store.message()).toEqual({ text: 'El fichero no es una copia de seguridad de Armario', error: true });
  });

  it('avisa si hace más de 14 días de la última copia y hay prendas', async () => {
    about.garments = 5;
    about.lastBackupAt = '2020-01-01T00:00:00.000Z';
    const { el } = await render();
    expect(el.querySelector('[data-testid="backup-due"]')).not.toBeNull();
  });

  it('no avisa sin prendas', async () => {
    const { el } = await render();
    expect(el.querySelector('[data-testid="backup-due"]')).toBeNull();
  });

  it('no avisa con una copia reciente', async () => {
    about.garments = 5;
    about.lastBackupAt = new Date().toISOString();
    const { el } = await render();
    expect(el.querySelector('[data-testid="backup-due"]')).toBeNull();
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
      about: vi.fn(async () => ({ appVersion: '1', schemaVersion: 2, dataPath: 'x', lastBackupAt: null, garments: 0 })),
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
