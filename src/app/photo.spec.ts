import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Api } from './api';
import { Photo, PhotoCache } from './photo';

@Component({
  imports: [Photo],
  template: `<app-photo [file]="file" [preview]="preview" [thumb]="false" alt="x" />`,
})
class Host {
  file: string | null = null;
  preview: string | null = null;
}

describe('Photo', () => {
  let getPhoto: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    getPhoto = vi.fn(async (f: string) => `data:image/jpeg;base64,${f}`);
    TestBed.configureTestingModule({ providers: [{ provide: Api, useValue: { available: true, bridge: { getPhoto } } }] });
  });

  async function render(file: string | null, preview: string | null = null) {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.file = file;
    fixture.componentInstance.preview = preview;
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('sin foto muestra el marcador', async () => {
    expect((await render(null)).textContent).toContain('Sin foto');
  });

  it('carga la foto guardada', async () => {
    const el = await render('aaa.jpg');
    expect(getPhoto).toHaveBeenCalledWith('aaa.jpg', false);
    expect(el.querySelector('img')?.getAttribute('src')).toBe('data:image/jpeg;base64,aaa.jpg');
  });

  it('la vista previa tiene prioridad y no pide nada', async () => {
    const el = await render('aaa.jpg', 'data:image/jpeg;base64,PREVIEW');
    expect(el.querySelector('img')?.getAttribute('src')).toBe('data:image/jpeg;base64,PREVIEW');
    expect(getPhoto).not.toHaveBeenCalled();
  });

  it('la caché evita pedir dos veces la misma foto y olvida los fallos', async () => {
    const cache = TestBed.inject(PhotoCache);
    await Promise.all([cache.get('b.jpg', true), cache.get('b.jpg', true)]);
    expect(getPhoto).toHaveBeenCalledTimes(1);
    getPhoto.mockRejectedValueOnce(new Error('no'));
    await expect(cache.get('c.jpg', true)).rejects.toThrow();
    await Promise.resolve();
    await cache.get('c.jpg', true);
    expect(getPhoto).toHaveBeenCalledTimes(3);
  });
});
