import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, GarmentSummary, errorMessage } from '../api';
import { BarList, Columns } from '../charts';
import { REVIEW_MONTHS, conditionStars } from '../garment-utils';
import { Store } from '../store';
import {
  StatsFilter, applyFilter, byColor, byCondition, byType, byYear, detailRows, emptyFilter, foldTail,
  isFiltered, kpis, percent, yearOf,
} from '../stats-utils';

const SYSTEM_SHORT: Record<string, string> = { LETTER: 'Letras', NUMERIC_EU: 'Numérica', SHOE_EU: 'Calzado', ONE: 'Única' };

@Component({
  selector: 'app-stats',
  imports: [FormsModule, NgTemplateOutlet, BarList, Columns],
  styles: `
    .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-bottom: 16px; }
    .tile { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 12px 14px; }
    .tile .l { color: var(--muted); font-size: 13px; }
    .tile .v { font-size: 30px; font-weight: 600; line-height: 1.2; }
    .tile .s { color: var(--muted); font-size: 12px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr)); gap: 16px; }
    .card { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 14px; min-width: 0; }
    .card h3 { margin: 0 0 10px; font-size: 15px; }
    .seg { display: inline-flex; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; }
    .seg button { border: 0; background: var(--surface); color: var(--text); padding: 6px 14px; min-height: 44px; font: inherit; cursor: pointer; }
    .seg button[aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 16%, transparent); font-weight: 600; }
    td.num, th.num { text-align: right; width: 1%; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .sp { flex: 1; }
  `,
  template: `
    <h2>Estadísticas</h2>

    <div class="row filters" role="group" aria-label="Filtros">
      <button class="btn" (click)="sheet.set(true)" aria-haspopup="dialog">Filtros{{ filtered() ? ' (activos)' : '' }}</button>
      @if (filtered()) { <button class="btn sm" (click)="reset()">Limpiar filtros</button> }
      <span class="sp"></span>
      <div class="seg" role="group" aria-label="Vista">
        <button [attr.aria-pressed]="view() === 'charts'" (click)="view.set('charts')">Gráficos</button>
        <button [attr.aria-pressed]="view() === 'tables'" (click)="view.set('tables')">Tablas</button>
      </div>
    </div>
    @if (sheet()) {
      <div class="sheet-scrim" (click)="sheet.set(false)"></div>
      <div class="sheet-panel" role="dialog" aria-modal="true" aria-label="Filtros">
        <label>Situación
          <select aria-label="Situación" [ngModel]="f().status" (ngModelChange)="set('status', $event)">
        <option value="ACTIVE">Activas</option><option value="DISCARDED">De baja</option><option value="ALL">Todas</option>
      </select>
        </label>
      <label>Tipo
          <select aria-label="Tipo" [ngModel]="f().typeId" (ngModelChange)="setType($event)">
        <option [ngValue]="null">Tipo: todos</option>
        @for (t of store.lookups().types; track t.id) { <option [ngValue]="t.id">{{ t['name'] }}</option> }
      </select>
        </label>
      <label>Subtipo
          <select aria-label="Subtipo" [disabled]="f().typeId === null" [ngModel]="f().subtypeId" (ngModelChange)="set('subtypeId', $event)">
        <option [ngValue]="null">Subtipo: todos</option>
        @for (s of subtypes(); track s.id) { <option [ngValue]="s.id">{{ s['name'] }}</option> }
      </select>
        </label>
      <label>Color
          <select aria-label="Color" [ngModel]="f().colorId" (ngModelChange)="set('colorId', $event)">
        <option [ngValue]="null">Color: todos</option>
        @for (c of store.lookups().colors; track c.id) { <option [ngValue]="c.id">{{ c['name'] }}</option> }
      </select>
        </label>
      <label>Estado
          <select aria-label="Estado" [ngModel]="f().conditionId" (ngModelChange)="set('conditionId', $event)">
        <option [ngValue]="null">Estado: todos</option>
        @for (c of store.lookups().conditions; track c.id) { <option [ngValue]="c.id">{{ stars(c['rank']) }}</option> }
      </select>
        </label>
      <label>Talla
          <select aria-label="Talla" [ngModel]="f().sizeId" (ngModelChange)="set('sizeId', $event)">
        <option [ngValue]="null">Talla: todas</option>
        @for (s of sizeOptions(); track s.id) { <option [ngValue]="s.id">{{ s.label }}</option> }
      </select>
        </label>
      <label>Temporada
          <select aria-label="Temporada" [ngModel]="f().seasonId" (ngModelChange)="set('seasonId', $event)">
        <option [ngValue]="null">Temporada: todas</option>
        @for (s of store.lookups().seasons; track s.id) { <option [ngValue]="s.id">{{ s['name'] }}</option> }
      </select>
        </label>
      <label>Año de adquisición
          <select aria-label="Año de adquisición" [ngModel]="f().year" (ngModelChange)="set('year', $event)">
        <option [ngValue]="null">Año: todos</option>
        @for (y of yearOptions(); track y) { <option [ngValue]="y">{{ y }}</option> }
        <option value="none">Sin fecha</option>
      </select>
        </label>
        <div class="row" style="margin: 0">
          <button class="btn" (click)="reset()">Limpiar</button>
          <button class="btn pri" (click)="sheet.set(false)">Ver {{ k().total }} prendas</button>
        </div>
      </div>
    }

    <div class="tiles">
      <div class="tile"><div class="l">Prendas</div><div class="v">{{ k().total }}</div><div class="s">{{ scope() }}</div></div>
      <div class="tile"><div class="l">Utilizables</div><div class="v">{{ k().usable }}</div><div class="s">{{ pct(k().usable) }} % del total</div></div>
      <div class="tile"><div class="l">En mal estado</div><div class="v">{{ k().unusable }}</div><div class="s">{{ pct(k().unusable) }} % del total</div></div>
      <div class="tile"><div class="l">Pendientes de revisión</div><div class="v">{{ k().due }}</div><div class="s">activas, más de {{ months }} meses</div></div>
    </div>

    @if (!list().length) {
      <p class="muted">No hay prendas con estos filtros.</p>
    } @else {
      <div class="grid">
        <section class="card" aria-labelledby="h-type">
          <h3 id="h-type">Por tipo</h3>
          @if (view() === 'charts') { <app-bar-list [items]="typeTop()" [total]="k().total" title="Prendas por tipo" /> }
          @else { <ng-container *ngTemplateOutlet="tbl; context: { rows: types(), name: 'Tipo' }" /> }
        </section>
        <section class="card" aria-labelledby="h-color">
          <h3 id="h-color">Por color principal</h3>
          @if (view() === 'charts') { <app-bar-list [items]="colorTop()" [total]="k().total" title="Prendas por color" /> }
          @else { <ng-container *ngTemplateOutlet="tbl; context: { rows: colors(), name: 'Color' }" /> }
        </section>
        <section class="card" aria-labelledby="h-cond">
          <h3 id="h-cond">Por estado</h3>
          @if (view() === 'charts') { <app-bar-list [items]="conditions()" [total]="k().total" title="Prendas por estado" /> }
          @else { <ng-container *ngTemplateOutlet="tbl; context: { rows: conditions(), name: 'Estado' }" /> }
        </section>
        <section class="card" aria-labelledby="h-year">
          <h3 id="h-year">Por año de adquisición</h3>
          @if (years().columns.length) {
            @if (view() === 'charts') { <app-columns [items]="years().columns" title="Prendas por año de adquisición" /> }
            @else { <ng-container *ngTemplateOutlet="tbl; context: { rows: years().columns, name: 'Año' }" /> }
          }
          @if (years().undated) { <p class="muted" style="margin-bottom: 0">{{ years().undated }} {{ years().undated === 1 ? 'prenda' : 'prendas' }} sin fecha de adquisición.</p> }
          @if (!years().columns.length) { <p class="muted">Ninguna prenda tiene fecha de adquisición.</p> }
        </section>
      </div>

      <section class="card" style="margin-top: 16px" aria-labelledby="h-detail">
        <div class="row" style="margin-bottom: 8px">
          <h3 id="h-detail" style="margin: 0">Detalle por tipo y subtipo</h3>
          <span class="sp"></span>
          <button class="btn sm" (click)="exportCsv()">Exportar CSV…</button>
        </div>
        <div class="scroll"><table>
          <thead><tr><th>Tipo</th><th>Subtipo</th><th class="num">Total</th><th class="num">Utilizables</th><th class="num">En mal estado</th></tr></thead>
          <tbody>
            @for (r of detail(); track r.type + '|' + r.subtype) {
              <tr><td>{{ r.type }}</td><td>{{ r.subtype }}</td><td class="num">{{ r.total }}</td><td class="num">{{ r.usable }}</td><td class="num">{{ r.unusable }}</td></tr>
            }
          </tbody>
        </table></div>
      </section>
    }

    <ng-template #tbl let-rows="rows" let-name="name">
      <div class="scroll"><table>
        <thead><tr><th>{{ name }}</th><th class="num">Prendas</th><th class="num">%</th></tr></thead>
        <tbody>
          @for (b of rows; track b.key) {
            <tr><td>{{ b.label }}@if (b.note) { <span class="muted"> · {{ b.note }}</span> }</td><td class="num">{{ b.count }}</td><td class="num">{{ pct(b.count) }}</td></tr>
          }
        </tbody>
      </table></div>
    </ng-template>
  `,
})
export class StatsPage {
  protected readonly store = inject(Store);
  private readonly api = inject(Api);

  protected readonly months = REVIEW_MONTHS;
  protected readonly all = signal<GarmentSummary[]>([]);
  protected readonly f = signal<StatsFilter>(emptyFilter());
  protected readonly view = signal<'charts' | 'tables'>('charts');
  protected readonly sheet = signal(false);

  protected readonly list = computed(() => applyFilter(this.all(), this.f()));
  protected readonly filtered = computed(() => isFiltered(this.f()));
  protected readonly k = computed(() => kpis(this.list()));
  protected readonly types = computed(() => byType(this.list()));
  protected readonly typeTop = computed(() => foldTail(this.types(), 12));
  protected readonly colors = computed(() => byColor(this.list()));
  protected readonly colorTop = computed(() => foldTail(this.colors(), 10));
  protected stars = (rank: unknown) => conditionStars(Number(rank));
  protected readonly conditions = computed(() => byCondition(this.list()));
  protected readonly years = computed(() => byYear(this.list()));
  protected readonly detail = computed(() => detailRows(this.list()));
  protected readonly scope = computed(() => ({ ACTIVE: 'activas', DISCARDED: 'de baja', ALL: 'activas y de baja' })[this.f().status]);

  /** Años presentes en todas las prendas, del más reciente al más antiguo. */
  protected readonly yearOptions = computed(() => {
    const ys = new Set<number>();
    for (const g of this.all()) { const y = yearOf(g); if (y !== null) ys.add(y); }
    return [...ys].sort((a, b) => b - a);
  });

  /** Tallas usadas por alguna prenda; se indica el sistema porque «42» existe en pantalón y calzado. */
  protected readonly sizeOptions = computed(() => {
    const used = new Set(this.all().map((g) => g.sizeId).filter((x): x is number => x !== null));
    return this.store.lookups().sizes
      .filter((s) => used.has(s.id as number))
      .map((s) => ({ id: s.id as number, label: `${s['name']} · ${SYSTEM_SHORT[String(s['sizeSystem'])] ?? ''}` }));
  });

  constructor() {
    void this.load();
  }

  protected subtypes = () => this.store.lookups().subtypes.filter((s) => s['typeId'] === this.f().typeId);
  protected pct = (n: number) => percent(n, this.k().total);

  protected set<K extends keyof StatsFilter>(key: K, value: StatsFilter[K]): void {
    this.f.update((f) => ({ ...f, [key]: value }));
  }

  protected setType(typeId: number | null): void {
    this.f.update((f) => ({ ...f, typeId, subtypeId: null }));
  }

  protected reset(): void {
    this.f.set(emptyFilter());
  }

  protected async exportCsv(): Promise<void> {
    try {
      const rows = this.detail().map((r) => [r.type, r.subtype === '—' ? '' : r.subtype, r.total, r.usable, r.unusable]);
      const r = await this.api.bridge.saveCsv('estadisticas.csv', ['Tipo', 'Subtipo', 'Total', 'Utilizables', 'En mal estado'], rows);
      if (r) this.store.notify(`Tabla exportada (${r.count} filas).`);
    } catch (e) {
      this.store.notify(errorMessage(e), true);
    }
  }

  private async load(): Promise<void> {
    try {
      this.all.set(await this.api.bridge.listGarments());
    } catch (e) {
      this.store.notify(errorMessage(e), true);
    }
  }
}
