import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Api } from './api';
import { App } from './app';

describe('App', () => {
  const bridge = {
    about: async () => ({ appVersion: '9.9.9', schemaVersion: 2, dataPath: 'x' }),
    getSettings: async () => ({ theme: 'dark' }),
  };

  beforeEach(() => {
    window.matchMedia ??= (() => ({ matches: false, addEventListener: () => {} })) as unknown as typeof window.matchMedia;
    delete document.documentElement.dataset['theme'];
  });

  function setup(api: unknown) {
    TestBed.configureTestingModule({ imports: [App], providers: [provideRouter([]), { provide: Api, useValue: api }] });
    return TestBed.createComponent(App);
  }

  it('muestra la navegación, la versión y aplica el tema guardado', async () => {
    const fixture = setup({ available: true, bridge });
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Armario');
    expect(el.textContent).toContain('Administración');
    expect(el.textContent).toContain('Versión 9.9.9');
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });

  it('avisa si no se ejecuta dentro de Electron', async () => {
    const fixture = setup({ available: false, bridge: undefined });
    await fixture.whenStable();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('dentro de Electron');
  });
});
