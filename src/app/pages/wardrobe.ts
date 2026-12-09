import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { Api, Category, GarmentSummary, errorMessage } from '../api';
import { REVIEW_MONTHS, colorLabel, conditionStars, conditionStarsLabel, garmentTitle, needsReview } from '../garment-utils';
import { Photo } from '../photo';
import { Store } from '../store';
import { typeIcon } from '../type-icons';
import { CATEGORY_TILES } from './targets';

type StatusFilter = 'ACTIVE' | 'DISCARDED' | 'ALL';

@Component({
  selector: 'app-wardrobe',
  imports: [FormsModule, RouterLink, Photo],
  styles: `
    .grid { display: grid; gap: 10px; padding-bottom: 72px; }
    .card { display: flex; gap: 12px; align-items: center; text-decoration: none; color: inherit; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 10px; min-height: 44px; }
    .card app-photo { width: 84px; flex: none; }
    .info { min-width: 0; flex: 1; }
    @media (hover: hover) { .card:hover, .cat:hover { border-color: var(--accent); } }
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
    .cats { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin-bottom: 8px; }
    @media (min-width: 600px) { .cats { grid-template-columns: repeat(4, 1fr); } }
    .cat { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; min-height: 96px; padding: 10px 6px; text-align: center; background: var(--surface); border: 1px solid var(--border); border-radius: 10px; color: var(--text); font: inherit; text-decoration: none; }
    .cat .ico { font-size: 28px; line-height: 1; }
    .cat .lbl { font-weight: 600; }
    .cat .sum { color: var(--muted); font-size: 13px; }
    .pending { display: flex; align-items: center; justify-content: center; min-height: 44px; margin: 8px 0 16px; text-decoration: none; }
    .back { display: inline-flex; align-items: center; min-height: 44px; margin-right: 8px; }
    .chip { cursor: pointer; min-height: 44px; padding: 4px 12px; border-radius: 99px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; }
    .chip.on { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 15%, transparent); }
  `,
  template: `
    <h2>Mi armario</h2>
    @if (!category()) {
      <div class="cats">
        @for (c of tiles(); track c.value) {
          <a class="cat" routerLink="/armario" [queryParams]="{ cat: c.value }">
            <span class="ico" aria-hidden="true" [innerHTML]="ico(c.icon)"></span>
            <span class="lbl">{{ c.label }}</span>
            <span class="sum">{{ count(c.count) }}</span>
          </a>
        }
      </div>
      <a class="btn pending" routerLink="/armario/pendientes">Ver prendas pendientes de revisar</a>
    } @else if (type() === null) {
      <p><a class="back" routerLink="/armario">← Categorías</a><b>{{ categoryLabel() }}</b></p>
      <div class="cats">
        @for (t of typeTiles(); track t.id) {
          <a class="cat" routerLink="/armario" [queryParams]="{ cat: category(), tipo: t.id }">
            <span class="ico" aria-hidden="true" [innerHTML]="ico(t.icon)"></span>
            <span class="lbl">{{ t.name }}</span>
            <span class="sum">{{ count(t.count) }}</span>
          </a>
        } @empty {
          <p class="muted">No hay tipos de prenda en esta categoría.</p>
        }
      </div>
    } @else {
      <p>
        <a class="back" routerLink="/armario" [queryParams]="{ cat: category() }">← {{ categoryLabel() }}</a><b>{{ typeName() }}</b>
        <span class="muted">({{ shown().length }} de {{ ofType().length }})</span>
      </p>
      <div class="search">
        <input type="search" placeholder="Buscar…" aria-label="Buscar" enterkeyhint="search" [ngModel]="q()" (ngModelChange)="q.set($event)" />
        <button class="btn" (click)="sheet.set(true)" aria-haspopup="dialog">Filtros{{ activeFilters() ? ' (' + activeFilters() + ')' : '' }}</button>
      </div>
      @if (sheet()) {
        <div class="scrim" (click)="sheet.set(false)"></div>
        <div class="sheet" role="dialog" aria-modal="true" aria-label="Filtros">
          <label>Color
            <select [ngModel]="colorId()" (ngModelChange)="colorId.set($event)">
              <option [ngValue]="null">Todos</option>
              @for (c of store.lookups().colors; track c.id) { <option [ngValue]="c.id">{{ c['name'] }}</option> }
            </select>
          </label>
          <label>Estado
            <select [ngModel]="conditionId()" (ngModelChange)="conditionId.set($event)">
              <option [ngValue]="null">Todos</option>
              @for (c of store.lookups().conditions; track c.id) { <option [ngValue]="c.id">{{ stars(c['rank']) }}</option> }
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
              <span [class.bad]="!g.conditionUsable" [attr.aria-label]="starsLabel(g.conditionRank)">{{ stars(g.conditionRank) }}</span>
              @if (g.status === 'DISCARDED') { · De baja }
              @else if (due(g)) { · <span class="warn">Revisar</span> }
              · {{ reviewed(g) }}
            </div>
            </div>
          </a>
        } @empty {
          <p class="muted">No hay prendas con estos filtros.</p>
        }
      </div>
      <a class="fab" routerLink="/armario/nueva" [queryParams]="{ tipo: type() }" aria-label="Añadir prenda">+</a>
    }
  `,
})
export class WardrobePage {
  protected readonly store = inject(Store);
  private readonly api = inject(Api);
  private readonly sanitizer = inject(DomSanitizer);
  protected readonly months = REVIEW_MONTHS;

  /** Nivel de la pantalla, en la URL (`?cat=TOP&tipo=3`) para que «atrás» y volver desde una ficha conserven el sitio. */
  readonly cat = input<string | undefined>();
  readonly tipo = input<string | undefined>();

  protected readonly all = signal<GarmentSummary[]>([]);
  protected readonly q = signal('');
  protected readonly colorId = signal<number | null>(null);
  protected readonly conditionId = signal<number | null>(null);
  protected readonly status = signal<StatusFilter>('ACTIVE');
  protected readonly onlyBad = signal(false);
  protected readonly onlyDue = signal(false);
  protected readonly sheet = signal(false);
  protected readonly activeFilters = computed(
    () => [this.colorId(), this.conditionId()].filter((v) => v !== null).length + (this.status() !== 'ACTIVE' ? 1 : 0),
  );

  protected readonly category = computed(() => CATEGORY_TILES.find((c) => c.value === this.cat())?.value ?? null);
  protected readonly type = computed(() => {
    const raw = this.tipo();
    const id = raw ? Number(raw) : NaN;
    return this.category() && Number.isInteger(id) ? id : null;
  });
  protected readonly categoryLabel = computed(() => CATEGORY_TILES.find((c) => c.value === this.category())?.label ?? '');
  protected readonly typeName = computed(() => String(this.store.lookups().types.find((t) => t.id === this.type())?.['name'] ?? ''));

  /** Los SVG de `type-icons.ts` son constantes del código (no datos del usuario); el emoji va como texto. */
  protected ico = (icon: string): string | SafeHtml => (icon.startsWith('<svg') ? this.sanitizer.bypassSecurityTrustHtml(icon) : icon);
  protected count = (n: number) => `${n} ${n === 1 ? 'prenda' : 'prendas'}`;

  /** Tipos activos (o con prendas), con su categoría y nº de prendas activas. */
  private readonly typeRows = computed(() => {
    const all = this.all();
    return this.store.lookups().types
      .map((t) => {
        const id = t.id as number;
        const name = String(t['name']);
        const category = (t['category'] as Category) ?? 'OTHER';
        const count = all.filter((g) => g.typeId === id && g.status === 'ACTIVE').length;
        return { id, name, category, icon: typeIcon(name, category), count, show: t.active || all.some((g) => g.typeId === id) };
      })
      .filter((t) => t.show);
  });
  protected readonly typeTiles = computed(() => this.typeRows().filter((t) => t.category === this.category()));
  /** Las categorías siempre; «Otros» solo si hay tipos sin categoría conocida. */
  protected readonly tiles = computed(() =>
    CATEGORY_TILES.filter((c) => c.value !== 'OTHER' || this.typeRows().some((t) => t.category === 'OTHER')).map((c) => ({
      ...c,
      count: this.typeRows().filter((t) => t.category === c.value).reduce((n, t) => n + t.count, 0),
    })),
  );

  protected clear(): void {
    this.colorId.set(null);
    this.conditionId.set(null);
    this.status.set('ACTIVE');
  }

  protected readonly ofType = computed(() => this.all().filter((g) => g.typeId === this.type()));
  private readonly isBad = (g: GarmentSummary) => g.status === 'ACTIVE' && !g.conditionUsable;
  protected readonly badCount = computed(() => this.ofType().filter(this.isBad).length);
  protected readonly dueCount = computed(() => this.ofType().filter((g) => needsReview(g)).length);

  protected readonly shown = computed(() => {
    const q = this.q().trim().toLowerCase();
    const [c, s, st] = [this.colorId(), this.conditionId(), this.status()];
    return this.ofType().filter(
      (g) =>
        (st === 'ALL' || g.status === st) &&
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
  protected reviewed = (g: GarmentSummary) => (g.lastReviewOn ? `Revisada ${g.lastReviewOn.split('-').reverse().join('/')}` : 'Sin revisiones');
  protected stars = (rank: unknown) => conditionStars(Number(rank));
  protected starsLabel = (rank: unknown) => conditionStarsLabel(Number(rank));
  protected due = (g: GarmentSummary) => needsReview(g);

  private async load(): Promise<void> {
    try {
      this.all.set(await this.api.bridge.listGarments());
    } catch (e) {
      this.store.notify(errorMessage(e), true);
    }
  }
}
