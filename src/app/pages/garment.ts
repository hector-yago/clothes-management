import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, CatalogRow, GarmentDetail, GarmentInput, ReviewInput, errorMessage } from '../api';
import { colorTree, conditionStars, conditionStarsLabel, garmentTitle, pastLifespan, today } from '../garment-utils';
import { Photo } from '../photo';
import { Store } from '../store';

const emptyModel = (): GarmentInput => ({
  id: null, typeId: null, subtypeId: null, primaryColorId: null, secondaryColorId: null, sizeId: null,
  conditionId: null, formalityId: null, acquiredOn: today(), notes: null, seasonIds: [],
});

/** Activos, más el valor actualmente elegido aunque esté desactivado. */
const selectable = (rows: CatalogRow[], current: number | null) => rows.filter((r) => r.active || r.id === current);

@Component({
  selector: 'app-garment',
  imports: [FormsModule, RouterLink, Photo],
  styles: `
    .cols { display: grid; grid-template-columns: 1fr; gap: 16px; align-items: start; }
    @media (min-width: 900px) { .cols { grid-template-columns: 1fr 1fr; } }
    .savebar { position: sticky; bottom: 0; background: var(--surface); padding: 10px 0; margin-top: 14px; border-top: 1px solid var(--border); }
    .seasons label { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; }
    input[type='checkbox'] { width: 22px; height: 22px; }
    .back { display: inline-flex; align-items: center; min-height: 44px; }
    .card { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 14px; }
    fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
    label.f { display: block; margin-top: 10px; color: var(--muted); font-size: 13px; }
    label.f > select, label.f > input, label.f > textarea { display: block; width: 100%; box-sizing: border-box; min-width: 0; margin-top: 3px; color: var(--text); }
    label.f > input[type=date] { -webkit-appearance: none; appearance: none; text-align: left; }
    .seasons { display: flex; gap: 12px; flex-wrap: wrap; margin-top: 4px; color: var(--text); }
    .photo { max-width: 260px; margin-bottom: 8px; }
    .tag { padding: 2px 10px; border-radius: 99px; font-size: 13px; font-weight: 600; vertical-align: middle; }
    .tag.vida { border: 1px solid currentColor; color: var(--warn); }
    .panel { border: 1px solid var(--danger); border-radius: 10px; padding: 12px; margin-top: 12px; }
    .scrim { position: fixed; inset: 0; background: rgb(0 0 0 / 0.45); z-index: 10; }
    .modal { position: fixed; z-index: 11; top: 50%; left: 50%; transform: translate(-50%, -50%); width: min(92vw, 420px); max-height: 85dvh; overflow-y: auto; margin: 0; background: var(--surface); }
    .hint { font-size: 12px; color: var(--muted); }
  `,
  template: `
    <p><a class="back" routerLink="/armario" [queryParams]="backParams()">← Volver al armario</a></p>
    <h2>
      {{ detail() ? title() : 'Nueva prenda' }}
      @if (pastLife()) { <span class="tag vida" title="Supera la vida útil habitual de este tipo de prenda">Fin de vida</span> }
    </h2>
    <div class="cols">
      <div class="card">
        <div class="photo">
          <app-photo [file]="detail()?.photoPath ?? null" [thumb]="false" [preview]="pendingPreview()" alt="Foto de la prenda" />
        </div>
        <div class="row">
          <button class="btn sm" (click)="pickPhoto()">{{ detail()?.photoPath || pendingPreview() ? 'Cambiar foto…' : 'Elegir foto… *' }}</button>
          @if (!detail() && pendingPreview()) { <button class="btn sm" (click)="removePhoto()">Quitar foto</button> }
          <span class="hint">Foto obligatoria (*) · JPG o PNG, hasta 25 MB</span>
        </div>
        <fieldset>
          <label class="f">Tipo *
            <select [(ngModel)]="model.typeId" (ngModelChange)="onTypeChange()">
              <option [ngValue]="null">Elige…</option>
              @for (t of types(); track t.id) { <option [ngValue]="t.id">{{ t['name'] }}</option> }
            </select>
          </label>
          <label class="f">Subtipo
            <select [(ngModel)]="model.subtypeId">
              <option [ngValue]="null">—</option>
              @for (s of subtypes(); track s.id) { <option [ngValue]="s.id">{{ s['name'] }}</option> }
            </select>
          </label>
          <label class="f">Estado *
            <select [(ngModel)]="model.conditionId">
              <option [ngValue]="null">Elige…</option>
              @for (c of conditions(); track c.id) { <option [ngValue]="c.id">{{ stars(c['rank']) }}</option> }
            </select>
            @if (detail()) { <span class="hint">Cambiarlo aquí registra una revisión con la fecha de hoy.</span> }
          </label>
          <label class="f">Color principal *
            <select [(ngModel)]="model.primaryColorId">
              <option [ngValue]="null">Elige…</option>
              @for (c of colors(model.primaryColorId); track c.id) { <option [ngValue]="c.id">{{ c.name }}</option> }
            </select>
          </label>
          <label class="f">Color secundario (opcional)
            <select [(ngModel)]="model.secondaryColorId">
              <option [ngValue]="null">—</option>
              @for (c of colors(model.secondaryColorId); track c.id) { <option [ngValue]="c.id">{{ c.name }}</option> }
            </select>
          </label>
          <label class="f">Talla
            <select [(ngModel)]="model.sizeId">
              <option [ngValue]="null">—</option>
              @for (s of sizes(); track s.id) { <option [ngValue]="s.id">{{ s['name'] }}</option> }
            </select>
          </label>
          <label class="f">Formalidad
            <select [(ngModel)]="model.formalityId">
              <option [ngValue]="null">—</option>
              @for (f of formalities(); track f.id) { <option [ngValue]="f.id">{{ f['name'] }}</option> }
            </select>
          </label>
          <div class="f" style="margin-top: 10px">
            <span class="muted" style="font-size: 13px">Temporadas</span>
            <div class="seasons">
              @for (s of store.lookups().seasons; track s.id) {
                <label><input type="checkbox" [checked]="model.seasonIds.includes(s.id!)" (change)="toggleSeason(s.id!, $any($event.target).checked)" /> {{ s['name'] }}</label>
              }
            </div>
          </div>
          <label class="f">Fecha de adquisición *
            <input type="date" required [max]="todayStr" [(ngModel)]="model.acquiredOn" />
          </label>
          <label class="f">Notas
            <textarea rows="3" maxlength="500" enterkeyhint="done" [(ngModel)]="model.notes"></textarea>
          </label>
        </fieldset>
        <div class="row savebar">
          <button class="btn pri" (click)="save()">Guardar</button>
          @if (detail()) { <button class="btn danger" (click)="showDelete.set(true)">Eliminar definitivamente…</button> }
        </div>
        @if (showDelete()) {
          <div class="scrim" (click)="showDelete.set(false)"></div>
          <div class="panel modal" role="dialog" aria-modal="true" aria-label="Eliminar definitivamente">
            <b>Eliminar definitivamente</b>
            <p>Se borrarán la prenda, su foto y sus revisiones. No se puede deshacer.</p>
            <div class="row" style="margin-top: 10px">
              <button class="btn danger" (click)="confirmDelete()">Eliminar</button>
              <button class="btn" (click)="showDelete.set(false)">Cancelar</button>
            </div>
          </div>
        }
      </div>

      <div class="card">
        <h3 style="margin-top: 0">Revisiones</h3>
        @if (!detail()) {
          <p class="muted">Guarda la prenda para poder añadir revisiones.</p>
        } @else {
          @if (detail()) {
            <div class="row">
              <input type="date" aria-label="Fecha de revisión" [max]="todayStr" [(ngModel)]="review.reviewedOn" />
              <select aria-label="Estado de la revisión" [(ngModel)]="review.conditionId">
                <option [ngValue]="null">Estado…</option>
                @for (c of conditionsActive(); track c.id) { <option [ngValue]="c.id">{{ stars(c['rank']) }}</option> }
              </select>
              <input type="text" enterkeyhint="done" autocapitalize="sentences" aria-label="Notas de la revisión" placeholder="Notas" maxlength="300" [(ngModel)]="review.notes" />
              <button class="btn sm pri" (click)="addReview()">+ Revisión</button>
            </div>
          }
          <div class="scroll"><table>
            <thead><tr><th>Fecha</th><th>Estado</th><th>Notas</th><th></th></tr></thead>
            <tbody>
              @for (r of detail()!.reviews; track r.id) {
                <tr>
                  <td>{{ r.reviewedOn }}</td><td [attr.aria-label]="starsLabel(rankOf(r.conditionId))">{{ stars(rankOf(r.conditionId)) }}</td><td>{{ r.notes }}</td>
                  <td><button class="btn sm danger" (click)="removeReview(r.id)">Borrar</button></td>
                </tr>
              } @empty {
                <tr><td colspan="4" class="muted">Sin revisiones.</td></tr>
              }
            </tbody>
          </table></div>
        }
      </div>
    </div>
  `,
})
export class GarmentPage {
  protected readonly store = inject(Store);
  private readonly api = inject(Api);
  private readonly router = inject(Router);

  /** Id de la ruta `/armario/:id`; ausente en `/armario/nueva`. */
  readonly id = input<string | undefined>();
  /** Tipo con el que se abre el alta («?tipo=3»), para que la prenda nueva ya lo traiga elegido. */
  readonly tipo = input<string | undefined>();
  /** Subtipo y color principal con los que se abre el alta desde un hueco de los objetivos (?subtipo=5&color=2). */
  readonly subtipo = input<string | undefined>();
  readonly color = input<string | undefined>();

  protected model: GarmentInput = emptyModel();
  protected review: ReviewInput = { reviewedOn: today(), conditionId: null, notes: null };
  protected readonly todayStr = today();
  protected readonly detail = signal<GarmentDetail | null>(null);
  protected readonly showDelete = signal(false);
  protected readonly pendingPreview = signal<string | null>(null);
  private pendingPhoto: string | null = null;

  protected readonly pastLife = computed(() => { const d = this.detail(); return !!d && pastLifespan(d); });
  protected readonly title = computed(() => (this.detail() ? garmentTitle(this.detail()!) : ''));

  /** Vuelve al nivel del armario donde está el tipo de la prenda. */
  protected backParams = () => {
    const t = this.store.lookups().types.find((x) => x.id === this.model.typeId);
    return t ? { cat: (t['category'] as string) ?? 'OTHER', tipo: t.id } : {};
  };

  constructor() {
    effect(() => {
      const raw = this.id();
      if (raw === undefined) {
        const t = Number(this.tipo());
        if (this.model.id === null && this.model.typeId === null && Number.isInteger(t) && this.store.lookups().types.some((x) => x.id === t && x.active)) {
          this.model.typeId = t;
          const st = Number(this.subtipo()), co = Number(this.color());
          if (this.subtipo() && this.subtypes().some((s) => s.id === st)) this.model.subtypeId = st;
          if (this.color() && this.colors(null).some((x) => x.id === co)) this.model.primaryColorId = co;
          this.onTypeChange();
        }
        return;
      }
      void this.load(Number(raw), true);
    });
  }

  // ----- Listas de los desplegables (activos + valor actual) -----
  protected types = () => selectable(this.store.lookups().types, this.model.typeId);
  protected subtypes = () =>
    selectable(this.store.lookups().subtypes, this.model.subtypeId).filter((s) => s['typeId'] === this.model.typeId);
  protected sizes = () => {
    const system = this.store.lookups().types.find((t) => t.id === this.model.typeId)?.['sizeSystem'];
    return selectable(this.store.lookups().sizes, this.model.sizeId).filter((s) => s['sizeSystem'] === system);
  };
  protected colors = (current: number | null) => colorTree(this.store.lookups().colors, (r) => r.active || r.id === current);
  protected stars = (rank: unknown) => conditionStars(Number(rank));
  protected starsLabel = (rank: unknown) => conditionStarsLabel(Number(rank));
  protected rankOf = (id: number) => this.store.lookups().conditions.find((c) => c.id === id)?.['rank'] ?? 5;
  protected conditions = () => selectable(this.store.lookups().conditions, this.model.conditionId);
  protected conditionsActive = () => this.store.lookups().conditions.filter((c) => c.active);
  protected formalities = () => selectable(this.store.lookups().formalities, this.model.formalityId);

  protected onTypeChange(): void {
    if (!this.subtypes().some((s) => s.id === this.model.subtypeId)) this.model.subtypeId = null;
    const sizes = this.sizes();
    if (!sizes.some((s) => s.id === this.model.sizeId)) this.model.sizeId = sizes.length === 1 ? (sizes[0].id as number) : null;
  }

  /** «Todo el año» y las estaciones son coherentes: marcarlo marca todas, desmarcarlo las quita; desmarcar una estación lo desmarca y completar las cuatro lo marca. */
  protected toggleSeason(id: number, on: boolean): void {
    const all = this.store.lookups().seasons;
    const yearId = all.find((s) => s['name'] === 'Todo el año')?.id ?? null;
    const ids = new Set(this.model.seasonIds);
    if (yearId !== null && id === yearId) {
      for (const s of all) if (on) ids.add(s.id!); else ids.delete(s.id!);
    } else {
      if (on) ids.add(id); else ids.delete(id);
      if (yearId !== null) {
        const parts = all.filter((s) => s.id !== yearId);
        if (parts.length > 0 && parts.every((s) => ids.has(s.id!))) ids.add(yearId); else ids.delete(yearId);
      }
    }
    this.model.seasonIds = [...ids];
  }

  // ----- Acciones -----
  protected async save(): Promise<void> {
    await this.run(async () => {
      if (!this.detail()?.photoPath && !this.pendingPhoto) throw new Error('La foto es obligatoria: elige una antes de guardar');
      const id = await this.api.bridge.saveGarment(this.model);
      if (this.model.id === null) {
        if (this.pendingPhoto) await this.api.bridge.setPhoto(id, this.pendingPhoto);
        this.store.notify('Prenda creada.');
      } else {
        this.store.notify('Guardado.');
      }
      await this.router.navigate(['/armario'], { queryParams: this.backParams() });
    });
  }

  protected async addReview(): Promise<void> {
    const d = this.detail();
    if (!d) return;
    await this.run(async () => {
      await this.api.bridge.addReview(d.id, this.review);
      this.review = { reviewedOn: today(), conditionId: null, notes: null };
      await this.load(d.id, false);
    });
  }

  protected async removeReview(reviewId: number): Promise<void> {
    const d = this.detail();
    if (!d || !confirm('¿Borrar esta revisión?')) return;
    await this.run(async () => {
      await this.api.bridge.removeReview(reviewId);
      await this.load(d.id, false);
    });
  }

  protected async confirmDelete(): Promise<void> {
    const d = this.detail();
    if (!d) return;
    await this.run(async () => {
      await this.api.bridge.deleteGarment(d.id);
      this.showDelete.set(false);
      this.store.notify('Prenda eliminada.');
      await this.router.navigate(['/armario'], { queryParams: this.backParams() });
    });
  }

  protected async pickPhoto(): Promise<void> {
    await this.run(async () => {
      const p = await this.api.bridge.pickPhoto();
      if (p) await this.usePhoto(p);
    });
  }

  protected async removePhoto(): Promise<void> {
    const d = this.detail();
    await this.run(async () => {
      if (d) {
        await this.api.bridge.removePhoto(d.id);
        await this.load(d.id, false);
      } else {
        this.pendingPhoto = null;
        this.pendingPreview.set(null);
      }
    });
  }

  /** Prenda guardada: la foto se aplica ya; prenda nueva: se guarda al pulsar «Guardar». */
  private async usePhoto(src: string): Promise<void> {
    const d = this.detail();
    if (d) {
      await this.api.bridge.setPhoto(d.id, src);
      await this.load(d.id, false);
    } else {
      this.pendingPreview.set(await this.api.bridge.previewPhoto(src));
      this.pendingPhoto = src;
    }
  }

  /** `fill` copia los datos al formulario; sin él solo se refresca la ficha (no se pierden cambios sin guardar). */
  private async load(id: number, fill: boolean): Promise<void> {
    await this.run(async () => {
      const d = await this.api.bridge.getGarment(id);
      this.detail.set(d);
      if (fill) {
        this.model = {
          id: d.id, typeId: d.typeId, subtypeId: d.subtypeId, primaryColorId: d.primaryColorId,
          secondaryColorId: d.secondaryColorId, sizeId: d.sizeId, conditionId: d.conditionId,
          formalityId: d.formalityId, acquiredOn: d.acquiredOn, notes: d.notes, seasonIds: [...d.seasonIds],
        };
      } else {
        this.model.conditionId = d.conditionId;
      }
    });
  }

  private async run(fn: () => Promise<void>): Promise<void> {
    try {
      await fn();
    } catch (e) {
      this.store.notify(errorMessage(e), true);
    }
  }
}
