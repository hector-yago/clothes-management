import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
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
    TestBed.configureTestingModule({ imports: [App], providers: [provideRouter([]), { provide: Api, useValue: api }, { provide: SwUpdate, useValue: { isEnabled: false } }] });
    return TestBed.createComponent(App);
  }

  it('muestra la navegación, la versión y aplica el tema guardado', async () => {
    const fixture = setup({ available: true, bridge });
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const labels = Array.from(el.querySelectorAll('nav a .lbl')).map((n) => n.textContent);
    expect(labels).toEqual(['Armario', 'Objetivos', 'Asesor', 'Estadísticas', 'Más']);
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });

  it('avisa si no hay almacenamiento disponible', async () => {
    const fixture = setup({ available: false, bridge: undefined });
    await fixture.whenStable();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('almacenamiento');
  });
});
