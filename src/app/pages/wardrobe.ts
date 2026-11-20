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
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 14px; }
    .card { display: block; text-decoration: none; color: inherit; background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 10px; cursor: pointer; }
    .card:hover { border-color: var(--accent); }
    .card.off { opacity: 0.6; }
    .card b { display: block; margin-top: 8px; }
    .meta { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin-top: 4px; font-size: 13px; color: var(--muted); }
    .sw { width: 12px; height: 12px; border-radius: 4px; border: 1px solid var(--border); display: inline-block; }
    .bad { color: var(--danger); } .warn { color: var(--warn); }
    .chip { cursor: pointer; padding: 4px 12px; border-radius: 99px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; }
    .chip.on { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 15%, transparent); }
  `,
  template: `
    <h2>Armario <span class="muted">({{ shown().length }} de {{ all().length }})</span></h2>
    <div class="row">
      <input type="search" placeholder="Buscar…" aria-label="Buscar" [ngModel]="q()" (ngModelChange)="q.set($event)" />
      <select aria-label="Tipo" [ngModel]="typeId()" (ngModelChange)="typeId.set($event)">
        <option [ngValue]="null">Tipo: todos</option>
        @for (t of store.lookups().types; track t.id) { <option [ngValue]="t.id">{{ t['name'] }}</option> }
      </select>
      <select aria-label="Color" [ngModel]="colorId()" (ngModelChange)="colorId.set($event)">
        <option [ngValue]="null">Color: todos</option>
        @for (c of store.lookups().colors; track c.id) { <option [ngValue]="c.id">{{ c['name'] }}</option> }
      </select>
      <select aria-label="Estado" [ngModel]="conditionId()" (ngModelChange)="conditionId.set($event)">
        <option [ngValue]="null">Estado: todos</option>
        @for (c of store.lookups().conditions; track c.id) { <option [ngValue]="c.id">{{ c['name'] }}</option> }
      </select>
      <select aria-label="Situación" [ngModel]="status()" (ngModelChange)="status.set($event)">
        <option value="ACTIVE">Activas</option>
        <option value="DISCARDED">De baja</option>
        <option value="ALL">Todas</option>
      </select>
      <a class="btn pri" routerLink="/armario/nueva">+ Nueva prenda</a>
    </div>
    <div class="row">
      <button class="chip bad" [class.on]="onlyBad()" (click)="onlyBad.set(!onlyBad())">Mal estado ({{ badCount() }})</button>
      <button class="chip warn" [class.on]="onlyDue()" (click)="onlyDue.set(!onlyDue())">Sin revisar &gt; {{ months }} meses ({{ dueCount() }})</button>
    </div>
    <div class="grid">
      @for (g of shown(); track g.id) {
        <a class="card" [class.off]="g.status === 'DISCARDED'" [routerLink]="['/armario', g.id]">
          <app-photo [file]="g.photoPath" [alt]="title(g)" />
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
        </a>
      } @empty {
        <p class="muted">No hay prendas con estos filtros.</p>
      }
    </div>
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
