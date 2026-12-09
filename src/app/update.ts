import { Injectable, inject, signal } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';

/** Aviso de nueva versión: el service worker descarga la nueva en segundo plano y la app pide recargar. */
@Injectable({ providedIn: 'root' })
export class AppUpdate {
  private readonly sw = inject(SwUpdate);
  readonly ready = signal(false);

  constructor() {
    if (!this.sw.isEnabled) return;
    this.sw.versionUpdates.subscribe((e) => {
      if (e.type === 'VERSION_READY') this.ready.set(true);
    });
    // Al volver a abrir la app instalada se busca una versión nueva.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void this.sw.checkForUpdate().catch(() => undefined);
    });
  }

  async apply(): Promise<void> {
    await this.sw.activateUpdate();
    document.location.reload();
  }
}
