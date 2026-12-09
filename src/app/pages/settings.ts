import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, Settings, errorMessage } from '../api';
import { Store } from '../store';

const mb = (bytes: number) => (bytes / (1024 * 1024)).toLocaleString('es-ES', { maximumFractionDigits: 1 });

@Component({
  selector: 'app-settings',
  imports: [FormsModule],
  styles: `
    .sw { display: flex; justify-content: space-between; align-items: center; gap: 12px; background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 10px 14px; margin-bottom: 8px; max-width: 640px; }
    .card { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 14px; max-width: 640px; }
    .card p { margin: 0 0 10px; }
    dl { display: grid; grid-template-columns: 180px 1fr; gap: 6px; } dt { color: var(--muted); } dd { margin: 0; overflow-wrap: anywhere; }
    .warn { color: var(--danger, #b3261e); font-weight: 600; margin: 8px 0 0; }
    h2.sec { margin-top: 28px; }
  `,
  template: `
    <h2>Ajustes</h2>
    <label class="sw">Tema
      <select [ngModel]="store.settings().theme" (ngModelChange)="setTheme($event)">
        <option value="light">Claro</option>
        <option value="dark">Oscuro</option>
        <option value="system">Sistema</option>
      </select>
    </label>

    <h2 class="sec">Almacenamiento</h2>
    <div class="card" data-testid="storage">
      <p>Tus datos y fotos viven solo en este dispositivo.</p>
      <dl>
        <dt>Protección</dt><dd>{{ persistText() }}</dd>
        <dt>Espacio usado</dt><dd>{{ usageText() }}</dd>
      </dl>
      @if (store.storage()?.nearLimit) {
        <p class="warn" role="alert">Queda poco espacio. Haz una copia y borra fotos que no necesites.</p>
      }
    </div>

    <h2 class="sec">Copia de seguridad</h2>
    <div class="card">
      <p>
        Guarda todos tus datos y fotos en un único fichero ZIP. Úsalo para tener una copia fuera del equipo
        o para pasar tu armario a otro ordenador.
      </p>
      <p class="muted">
        {{ store.about()?.lastBackupAt ? 'Última copia: ' + lastBackup() : 'Todavía no has hecho ninguna copia desde esta aplicación.' }}
      </p>
      <div class="row" style="margin-bottom: 0">
        <button class="btn pri" [disabled]="busy()" (click)="createBackup()">Crear copia…</button>
        <button class="btn" [disabled]="busy()" (click)="restoreBackup()">Restaurar copia…</button>
      </div>
      <p class="muted" style="margin: 10px 0 0; font-size: 13px">
        Al restaurar se sustituyen los datos actuales; antes se guarda automáticamente una copia de lo que tienes
        ahora en la carpeta «backups» de los datos (se conservan las 5 últimas).
      </p>
    </div>

    <h2 class="sec">Pasar los datos a la versión móvil</h2>
    <div class="card">
      <p>Genera un fichero con todos tus datos y fotos para importarlos en Armario para iPhone.</p>
      <button class="btn" [disabled]="busy()" (click)="exportForPwa()">Exportar para la versión móvil…</button>
    </div>

    <h2 class="sec">Acerca de</h2>
    <dl>
      <dt>Versión de la app</dt><dd>{{ store.about()?.appVersion }}</dd>
      <dt>Versión del esquema</dt><dd>{{ store.about()?.schemaVersion }}</dd>
      <dt>Carpeta de datos</dt><dd>{{ store.about()?.dataPath }}</dd>
    </dl>
  `,
})
export class SettingsPage {
  protected readonly store = inject(Store);
  private readonly api = inject(Api);
  protected readonly busy = signal(false);

  protected persistText(): string {
    const p = this.store.storage()?.persisted;
    if (p === true) return 'Protegido: el navegador no borrará los datos por su cuenta.';
    if (p === false) return 'Sin proteger: instala la app en la pantalla de inicio y haz copias con frecuencia.';
    return 'No se puede comprobar en este navegador.';
  }

  protected usageText(): string {
    const s = this.store.storage();
    if (!s || s.usage === null) return 'Desconocido';
    return s.quota ? `${mb(s.usage)} MB de ${mb(s.quota)} MB (${Math.round((s.usage / s.quota) * 100)} %)` : `${mb(s.usage)} MB`;
  }

  protected lastBackup(): string {
    const d = new Date(this.store.about()?.lastBackupAt ?? '');
    return isNaN(d.getTime()) ? '—' : d.toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' });
  }

  protected async setTheme(theme: Settings['theme']): Promise<void> {
    await this.run(async () => {
      this.store.settings.set(await this.api.bridge.setSettings({ theme }));
    });
  }

  protected async createBackup(): Promise<void> {
    await this.run(async () => {
      const r = await this.api.bridge.createBackup();
      if (!r) return;
      await this.store.reload();
      this.store.notify(`Copia guardada: ${r.photos} ficheros de fotos, ${mb(r.bytes)} MB.`);
    });
  }

  protected async exportForPwa(): Promise<void> {
    await this.run(async () => {
      const r = await this.api.bridge.exportForPwa();
      if (r) this.store.notify(`Exportación guardada: ${r.photos} ficheros de fotos, ${mb(r.bytes)} MB.`);
    });
  }

  protected async restoreBackup(): Promise<void> {
    await this.run(async () => {
      const r = await this.api.bridge.restoreBackup();
      if (!r) return;
      this.store.notify('Copia restaurada. Recargando…');
    });
  }

  private async run(fn: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    try {
      await fn();
    } catch (e) {
      this.store.notify(errorMessage(e), true);
    } finally {
      this.busy.set(false);
    }
  }
}
