import { Component, Injectable, effect, inject, input, signal } from '@angular/core';
import { Api } from './api';

/** Caché de fotos (data URL) para no pedir al proceso principal la misma imagen varias veces. */
@Injectable({ providedIn: 'root' })
export class PhotoCache {
  private readonly api = inject(Api);
  private readonly cache = new Map<string, Promise<string>>();

  get(file: string, thumb: boolean): Promise<string> {
    const key = (thumb ? 't:' : 'f:') + file;
    let p = this.cache.get(key);
    if (!p) {
      p = this.api.bridge.getPhoto(file, thumb);
      p.catch(() => this.cache.delete(key));
      this.cache.set(key, p);
    }
    return p;
  }
}

@Component({
  selector: 'app-photo',
  styles: `
    :host { display: block; }
    .box { width: 100%; aspect-ratio: 4 / 3; border-radius: 8px; background: var(--border); display: grid; place-items: center; color: var(--muted); overflow: hidden; }
    img { width: 100%; height: 100%; object-fit: cover; display: block; }
  `,
  template: `
    <div class="box">
      @if (src(); as s) {
        <img [src]="s" [alt]="alt()" />
      } @else {
        <span>{{ file() ? '…' : 'Sin foto' }}</span>
      }
    </div>
  `,
})
export class Photo {
  private readonly cache = inject(PhotoCache);
  readonly file = input<string | null>(null);
  readonly thumb = input(true);
  readonly alt = input('');
  /** Vista previa ya resuelta (foto aún sin guardar); tiene prioridad sobre `file`. */
  readonly preview = input<string | null>(null);
  protected readonly src = signal<string | null>(null);

  constructor() {
    effect((onCleanup) => {
      const preview = this.preview();
      const file = this.file();
      let stale = false;
      onCleanup(() => (stale = true));
      if (preview) { this.src.set(preview); return; }
      if (!file) { this.src.set(null); return; }
      this.src.set(null);
      this.cache.get(file, this.thumb()).then((s) => { if (!stale) this.src.set(s); }, () => undefined);
    });
  }
}
