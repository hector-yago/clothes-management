import { Injectable, effect, inject, signal } from '@angular/core';
import { About, Api, CatalogKey, CatalogRow, Settings, StorageStatus, errorMessage } from './api';

function emptyLookups(): Record<CatalogKey, CatalogRow[]> {
  return { types: [], subtypes: [], colors: [], sizes: [], conditions: [], disposalReasons: [], seasons: [], formalities: [] };
}

@Injectable({ providedIn: 'root' })
export class Store {
  private readonly api = inject(Api);
  readonly about = signal<About | null>(null);
  readonly settings = signal<Settings>({ theme: 'system' });
  readonly storage = signal<StorageStatus | null>(null);
  readonly message = signal<{ text: string; error: boolean } | null>(null);
  /** Todos los desplegables (activos e inactivos); cada pantalla filtra los activos que necesite. */
  readonly lookups = signal<Record<CatalogKey, CatalogRow[]>>(emptyLookups());

  private readonly dark = window.matchMedia('(prefers-color-scheme: dark)');

  constructor() {
    this.dark.addEventListener('change', () => this.applyTheme());
    effect(() => {
      this.settings();
      this.applyTheme();
    });
    void this.reload();
  }

  async reload(): Promise<void> {
    if (!this.api.available) {
      this.notify('No se puede acceder al almacenamiento de este dispositivo.', true);
      return;
    }
    try {
      const [about, settings] = await Promise.all([this.api.bridge.about(), this.api.bridge.getSettings()]);
      this.about.set(about);
      this.settings.set(settings);
      await this.loadLookups();
      // Se pide una vez al arrancar; Ajustes muestra el resultado.
      this.storage.set(await this.api.bridge.storageStatus(true));
    } catch (e) {
      this.notify(errorMessage(e), true);
    }
  }

  async loadLookups(): Promise<void> {
    const keys = Object.keys(emptyLookups()) as CatalogKey[];
    const lists = await Promise.all(keys.map((k) => this.api.bridge.listCatalog(k)));
    this.lookups.set(Object.fromEntries(keys.map((k, i) => [k, lists[i]])) as Record<CatalogKey, CatalogRow[]>);
  }

  notify(text: string, error = false): void {
    this.message.set({ text, error });
    setTimeout(() => {
      if (this.message()?.text === text) this.message.set(null);
    }, 6000);
  }

  private applyTheme(): void {
    const t = this.settings().theme;
    const resolved = t === 'system' ? (this.dark.matches ? 'dark' : 'light') : t;
    document.documentElement.dataset['theme'] = resolved;
  }
}
