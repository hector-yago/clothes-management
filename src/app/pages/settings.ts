import { Component, inject, signal } from '@angular/core';
import { Api, Settings, errorMessage } from '../api';
import { BackupPreview } from '../api';
import { backupDue } from '../data/backup';
import { Store } from '../store';

const mb = (bytes: number) => (bytes / (1024 * 1024)).toLocaleString('es-ES', { maximumFractionDigits: 1 });

@Component({
  selector: 'app-settings',
  styles: `
    .card { background: var(--surface); border-radius: 14px; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08), 0 4px 14px rgba(0, 0, 0, 0.06); padding: 14px; margin-bottom: 16px; max-width: 640px; }
    .card h3 { margin: 0 0 8px; font-size: 1rem; }
    .card p { margin: 6px 0 10px; }
    .seg { display: flex; border: 1px solid var(--border); border-radius: 10px; overflow: hidden; }
    .seg button { flex: 1; min-height: 44px; border: 0; border-right: 1px solid var(--border); background: transparent; color: var(--text); font: inherit; cursor: pointer; }
    .seg button:last-child { border-right: 0; }
    .seg button[aria-pressed='true'] { background: var(--accent); color: #fff; font-weight: 600; }
    :root[data-theme='dark'] .seg button[aria-pressed='true'] { color: #0b1020; }
    .seg button:disabled { opacity: 0.5; cursor: default; }
    dl { display: grid; grid-template-columns: 180px 1fr; gap: 6px; } dt { color: var(--muted); } dd { margin: 0; overflow-wrap: anywhere; }
    .warn { color: var(--danger, #b3261e); font-weight: 600; margin: 8px 0 0; }
  `,
  template: `
    <h2>Ajustes</h2>
    <div class="card">
      <h3>Apariencia</h3>
      <div class="seg" role="group" aria-label="Tema">
        @for (t of themes; track t.value) {
          <button type="button" [attr.aria-pressed]="store.settings().theme === t.value" [disabled]="busy()" (click)="setTheme(t.value)">{{ t.label }}</button>
        }
      </div>
    </div>

    <div class="card" data-testid="storage">
      <h3>Almacenamiento</h3>
      <p>Tus datos y fotos viven solo en este dispositivo.</p>
      <dl>
        <dt>Protección</dt><dd>{{ persistText() }}</dd>
        <dt>Espacio usado</dt><dd>{{ usageText() }}</dd>
      </dl>
      @if (store.storage()?.nearLimit) {
        <p class="warn" role="alert">Queda poco espacio. Haz una copia y borra fotos que no necesites.</p>
      }
    </div>

    <div class="card">
      <h3>Copia de seguridad</h3>
      <p>
        Guarda todos tus datos y fotos en un único fichero ZIP. Compártelo a Archivos o iCloud para tener una copia
        fuera del móvil, o úsalo para pasar tu armario de un dispositivo a otro.
      </p>
      <p class="muted">
        {{ store.about()?.lastBackupAt ? 'Última copia: ' + lastBackup() : 'Todavía no has hecho ninguna copia desde esta aplicación.' }}
      </p>
      @if (due()) {
        <p class="warn" role="alert" data-testid="backup-due">Hace más de 14 días que no haces una copia. Crea una ahora.</p>
      }
      <div class="row" style="margin-bottom: 0">
        <button class="btn pri" [disabled]="busy()" (click)="createBackup()">Crear copia…</button>
        <button class="btn" [disabled]="busy()" (click)="chooseBackup()">Restaurar o importar…</button>
      </div>
      @if (preview(); as p) {
        <div class="card" style="margin-top: 12px; box-shadow: none; border: 1px solid var(--border)" data-testid="restore-preview" role="alertdialog" aria-label="Confirmar restauración">
          <p>
            <b>{{ p.source === 'desktop' ? 'Datos de la versión de escritorio' : 'Copia de Armario' }}</b>
            · {{ p.garments }} prendas, {{ p.photos }} fotos · {{ dateText(p.createdAt) }}
          </p>
          <p class="muted">Se sustituirán todos los datos actuales. Antes se guarda una copia automática por si algo falla.</p>
          <div class="row" style="margin-bottom: 0">
            <button class="btn pri" [disabled]="busy()" (click)="restoreBackup()">Sustituir mis datos</button>
            <button class="btn" [disabled]="busy()" (click)="cancelRestore()">Cancelar</button>
          </div>
        </div>
      }
      <p class="muted" style="margin: 10px 0 0; font-size: 13px">
        Se conservan las 7 últimas copias automáticas de los datos (sin fotos) dentro de la app.
      </p>
    </div>

    <div class="card">
      <h3>Instalar en el iPhone</h3>
      <p>En Safari: Compartir → «Añadir a pantalla de inicio». Ábrela siempre desde ese icono para que iOS conserve tus datos.</p>
    </div>

    <div class="card">
      <h3>Acerca de</h3>
      <dl>
        <dt>Versión de la app</dt><dd>{{ store.about()?.appVersion }}</dd>
        <dt>Versión del esquema</dt><dd>{{ store.about()?.schemaVersion }}</dd>
      </dl>
    </div>
  `,
})
export class SettingsPage {
  protected readonly store = inject(Store);
  private readonly api = inject(Api);
  protected readonly themes: { value: Settings['theme']; label: string }[] = [
    { value: 'system', label: 'Sistema' },
    { value: 'light', label: 'Claro' },
    { value: 'dark', label: 'Oscuro' },
  ];
  protected readonly busy = signal(false);
  protected readonly preview = signal<BackupPreview | null>(null);

  protected due(): boolean {
    const a = this.store.about();
    return !!a && backupDue(a.lastBackupAt, a.garments > 0, null);
  }

  protected dateText(iso: string): string {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-ES', { dateStyle: 'long' });
  }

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
      this.store.notify(`Copia ${r.delivery === 'shared' ? 'compartida' : 'descargada'}: ${r.photos} fotos, ${mb(r.bytes)} MB.`);
    });
  }

  protected async chooseBackup(): Promise<void> {
    await this.run(async () => {
      this.preview.set(await this.api.bridge.chooseBackup());
    });
  }

  protected cancelRestore(): void {
    this.api.bridge.cancelBackup();
    this.preview.set(null);
  }

  protected async restoreBackup(): Promise<void> {
    await this.run(async () => {
      const r = await this.api.bridge.restoreBackup();
      this.preview.set(null);
      await this.store.reload();
      this.store.notify(`Datos restaurados (${r.photos} fotos${r.skippedPhotos ? `, ${r.skippedPhotos} sin poder importar` : ''}).`);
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
