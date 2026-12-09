import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, GarmentSummary, errorMessage } from '../api';
import { REVIEW_MONTHS, colorLabel, garmentTitle, needsReview } from '../garment-utils';
import { Photo } from '../photo';
import { Store } from '../store';

type StatusFilter = 'ACTIVE' | 'DISCARDED' | 'ALL';

@Component({
  selector: 'app-wardrobe',
  imports: [FormsModule, RouterLink, Photo],
  styles: `
    .grid { display: grid; gap: 10px; padding-bottom: 72px; }
    .card { display: flex; gap: 12px; align-items: center; text-decoration: none; color: inherit; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 10px; min-height: 44px; }
    .card app-photo { width: 84px; flex: none; }
    .info { min-width: 0; flex: 1; }
    @media (hover: hover) { .card:hover { border-color: var(--accent); } }
    .search { display: flex; gap: 8px; margin-bottom: 12px; }
    .search input { flex: 1; min-width: 0; }
    .fab { position: fixed; right: max(16px, env(safe-area-inset-right)); bottom: calc(72px + env(safe-area-inset-bottom)); width: 56px; height: 56px; border-radius: 50%; display: grid; place-items: center; font-size: 28px; text-decoration: none; background: var(--accent); color: #fff; box-shadow: 0 2px 10px rgb(0 0 0 / 0.3); z-index: 5; }
    :root[data-theme='dark'] .fab { color: #0b1020; }
    .scrim { position: fixed; inset: 0; background: rgb(0 0 0 / 0.45); z-index: 10; }
    .sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 11; background: var(--surface); border-radius: 16px 16px 0 0; padding: 16px 16px calc(16px + env(safe-area-inset-bottom)); max-height: 85dvh; overflow-y: auto; display: grid; gap: 10px; }
    .sheet label { display: grid; gap: 4px; color: var(--muted); font-size: 13px; }
    .sheet select { width: 100%; }
    .card.off { opacity: 0.6; }
    .card b { display: block; }
    .meta { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin-top: 4px; font-size: 13px; color: var(--muted); }
    .sw { width: 12px; height: 12px; border-radius: 4px; border: 1px solid var(--border); display: inline-block; }
    .bad { color: var(--danger); } .warn { color: var(--warn); }
    .chip { cursor: pointer; min-height: 44px; padding: 4px 12px; border-radius: 99px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; }
    .chip.on { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 15%, transparent); }
  `,
  template: `
    <h2>Armario <span class="muted">({{ shown().length }} de {{ all().length }})</span></h2>
    <div class="search">
      <input type="search" placeholder="Buscar…" aria-label="Buscar" enterkeyhint="search" [ngModel]="q()" (ngModelChange)="q.set($event)" />
      <button class="btn" (click)="sheet.set(true)" aria-haspopup="dialog">Filtros{{ activeFilters() ? ' (' + activeFilters() + ')' : '' }}</button>
    </div>
    @if (sheet()) {
      <div class="scrim" (click)="sheet.set(false)"></div>
      <div class="sheet" role="dialog" aria-modal="true" aria-label="Filtros">
        <label>Tipo
          <select [ngModel]="typeId()" (ngModelChange)="typeId.set($event)">
            <option [ngValue]="null">Todos</option>
            @for (t of store.lookups().types; track t.id) { <option [ngValue]="t.id">{{ t['name'] }}</option> }
          </select>
        </label>
        <label>Color
          <select [ngModel]="colorId()" (ngModelChange)="colorId.set($event)">
            <option [ngValue]="null">Todos</option>
            @for (c of store.lookups().colors; track c.id) { <option [ngValue]="c.id">{{ c['name'] }}</option> }
          </select>
        </label>
        <label>Estado
          <select [ngModel]="conditionId()" (ngModelChange)="conditionId.set($event)">
            <option [ngValue]="null">Todos</option>
            @for (c of store.lookups().conditions; track c.id) { <option [ngValue]="c.id">{{ c['name'] }}</option> }
          </select>
        </label>
        <label>Situación
          <select [ngModel]="status()" (ngModelChange)="status.set($event)">
            <option value="ACTIVE">Activas</option>
            <option value="DISCARDED">De baja</option>
            <option value="ALL">Todas</option>
          </select>
        </label>
        <div class="row" style="margin: 0">
          <button class="btn" (click)="clear()">Quitar filtros</button>
          <button class="btn pri" (click)="sheet.set(false)">Ver {{ shown().length }} prendas</button>
        </div>
      </div>
    }
    <div class="row">
      <button class="chip bad" [class.on]="onlyBad()" (click)="onlyBad.set(!onlyBad())">Mal estado ({{ badCount() }})</button>
      <button class="chip warn" [class.on]="onlyDue()" (click)="onlyDue.set(!onlyDue())">Sin revisar &gt; {{ months }} meses ({{ dueCount() }})</button>
    </div>
    <div class="grid">
      @for (g of shown(); track g.id) {
        <a class="card" [class.off]="g.status === 'DISCARDED'" [routerLink]="['/armario', g.id]">
          <app-photo [file]="g.photoPath" [alt]="title(g)" />
          <div class="info">
          <b>{{ title(g) }}</b>
          <div class="meta">
            <span class="sw" [style.background]="g.primaryColorHex"></span>{{ color(g) }}
            @if (g.sizeName) { · {{ g.sizeName }} }
          </div>
          <div class="meta">
            <span [class.bad]="!g.conditionUsable">{{ g.conditionName }}</span>
            @if (g.status === 'DISCARDED') { · De baja }
            @else if (due(g)) { · <span class="warn">Revisar</span> }
          </div>
          </div>
        </a>
      } @empty {
        <p class="muted">No hay prendas con estos filtros.</p>
      }
    </div>
    <a class="fab" routerLink="/armario/nueva" aria-label="Añadir prenda">+</a>
  `,
})
export class WardrobePage {
  protected readonly store = inject(Store);
  private readonly api = inject(Api);
  protected readonly router = inject(Router);
  protected readonly months = REVIEW_MONTHS;

  protected readonly all = signal<GarmentSummary[]>([]);
  protected readonly q = signal('');
  protected readonly typeId = signal<number | null>(null);
  protected readonly colorId = signal<number | null>(null);
  protected readonly conditionId = signal<number | null>(null);
  protected readonly status = signal<StatusFilter>('ACTIVE');
  protected readonly onlyBad = signal(false);
  protected readonly onlyDue = signal(false);
  protected readonly sheet = signal(false);
  protected readonly activeFilters = computed(
    () => [this.typeId(), this.colorId(), this.conditionId()].filter((v) => v !== null).length + (this.status() !== 'ACTIVE' ? 1 : 0),
  );

  protected clear(): void {
    this.typeId.set(null);
    this.colorId.set(null);
    this.conditionId.set(null);
    this.status.set('ACTIVE');
  }

  private readonly isBad = (g: GarmentSummary) => g.status === 'ACTIVE' && !g.conditionUsable;
  protected readonly badCount = computed(() => this.all().filter(this.isBad).length);
  protected readonly dueCount = computed(() => this.all().filter((g) => needsReview(g)).length);

  protected readonly shown = computed(() => {
    const q = this.q().trim().toLowerCase();
    const [t, c, s, st] = [this.typeId(), this.colorId(), this.conditionId(), this.status()];
    return this.all().filter(
      (g) =>
        (st === 'ALL' || g.status === st) &&
        (t === null || g.typeId === t) &&
        (c === null || g.primaryColorId === c || g.secondaryColorId === c) &&
        (s === null || g.conditionId === s) &&
        (!this.onlyBad() || this.isBad(g)) &&
        (!this.onlyDue() || needsReview(g)) &&
        (!q || `${garmentTitle(g)} ${colorLabel(g)} ${g.notes ?? ''}`.toLowerCase().includes(q)),
    );
  });

  constructor() {
    void this.load();
  }

  protected title = garmentTitle;
  protected color = colorLabel;
  protected due = (g: GarmentSummary) => needsReview(g);

  private async load(): Promise<void> {
    try {
      this.all.set(await this.api.bridge.listGarments());
    } catch (e) {
      this.store.notify(errorMessage(e), true);
    }
  }
}
