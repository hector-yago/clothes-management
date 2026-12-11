import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { Api, Category, GarmentSummary, TargetRow, errorMessage } from '../api';
import { actionTag, colorLabel, conditionStars, conditionStarsLabel, garmentTitle, needsReview, pastLifespan } from '../garment-utils';
import { Photo } from '../photo';
import { Store } from '../store';
import { planType } from '../targets-utils';
import { typeIcon } from '../type-icons';
import { CATEGORY_TILES } from './targets';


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
    .cat { position: relative; }
    .cat .tgt { position: absolute; top: 6px; right: 6px; min-width: 24px; padding: 2px 6px; border-radius: 12px; background: var(--border); color: var(--text); font-size: 12px; font-weight: 600; line-height: 1.4; }
    .cat .ico { font-size: 28px; line-height: 1; }
    .cat .lbl { font-weight: 600; }
    .cat .sum { color: var(--muted); font-size: 13px; }
    .tag { font-size: 12px; font-weight: 600; border-radius: 10px; padding: 1px 8px; border: 1px solid var(--border); }
    .tag.need { color: var(--ok, #1a7f37); border-color: currentColor; }
    .tag.spare { color: var(--danger); border-color: currentColor; }
    .tag.vida { color: var(--warn); border-color: currentColor; }
    .tag.tirar { color: var(--danger); background: color-mix(in srgb, var(--danger) 14%, var(--surface)); }
    .tag.donar { color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, var(--surface)); }
    .tag.sustituir { color: var(--warn); background: color-mix(in srgb, var(--warn) 14%, var(--surface)); }
    .split-h { margin: 6px 0 0; padding-top: 12px; border-top: 1px dashed var(--border); font-size: 13px; color: var(--muted); }
    .missing-h { margin: 16px 0 4px; padding-top: 12px; border-top: 1px dashed var(--border); font-size: 13px; color: var(--muted); }
    .card.missing { background: color-mix(in srgb, var(--danger) 14%, var(--surface)); border-color: var(--danger); }
    .pending { display: flex; align-items: center; justify-content: center; min-height: 44px; margin: 8px 0 8px; text-decoration: none; }
    .back { display: inline-flex; align-items: center; min-height: 44px; margin-right: 8px; }
  `,
  template: `
    <h2>Mi armario ({{ total() }})</h2>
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
      <a class="btn pending" routerLink="/armario/deshechar">Ver prendas a deshechar</a>
    } @else if (type() === null) {
      <p><a class="back" routerLink="/armario">← Categorías</a><b>{{ categoryLabel() }}</b></p>
      <div class="cats">
        @for (t of typeTiles(); track t.id) {
          <a class="cat" routerLink="/armario" [queryParams]="{ cat: category(), tipo: t.id }">
            <span class="ico" aria-hidden="true" [innerHTML]="ico(t.icon)"></span>
            <span class="lbl">{{ t.name }}</span>
            <span class="sum">{{ count(t.count) }}</span>
            @if (t.target > 0) { <span class="tgt" [attr.aria-label]="'Objetivo: ' + t.target" title="Objetivo">◎ {{ t.target }}</span> }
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
        <select aria-label="Ordenar por" [ngModel]="sort()" (ngModelChange)="sort.set($event)">
          <option value="recent">Más recientes</option>
          <option value="best">Mejor estado primero</option>
          <option value="worst">Peor estado primero</option>
        </select>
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
          <div class="row" style="margin: 0">
            <button class="btn" (click)="clear()">Quitar filtros</button>
            <button class="btn pri" (click)="sheet.set(false)">Ver {{ shown().length }} prendas</button>
          </div>
        </div>
      }
      <div class="grid">
        @for (g of shown(); track g.id) {
          @if (g.id === firstSpareId()) { <p class="split-h">No necesarias</p> }
          <a class="card" [routerLink]="['/armario', g.id]">
            <app-photo [file]="g.photoPath" [alt]="title(g)" />
            <div class="info">
            <b>{{ title(g) }}</b>
            @if (hasTargets() && g.conditionUsable) {
              @if (plan().needed.has(g.id)) { <span class="tag need">Necesaria</span> } @else { <span class="tag spare">No necesaria</span> }
            }
            @if (pastLife(g)) { <span class="tag vida" title="Supera la vida útil habitual de este tipo de prenda">Fin de vida</span> }
            <div class="meta">
              <span class="sw" [style.background]="g.primaryColorHex"></span>{{ color(g) }}
              @if (g.sizeName) { · {{ g.sizeName }} }
            </div>
            @if (action(g); as a) { <span class="tag" [class.tirar]="a === 'Tirar'" [class.donar]="a === 'Donar'" [class.sustituir]="a === 'Sustituir'">{{ a }}</span> }
            <div class="meta">
              <span [class.bad]="!g.conditionUsable" [attr.aria-label]="starsLabel(g.conditionRank)">{{ stars(g.conditionRank) }}</span>
              @if (due(g)) { · <span class="warn">Revisar</span> }
              · {{ reviewed(g) }}
            </div>
            @if (g.acquiredOn) { <div class="meta">Adquirida {{ acquired(g) }}</div> }
            </div>
          </a>
        } @empty {
          <p class="muted">No hay prendas con estos filtros.</p>
        }
      </div>
      @if (plan().missing.length) {
        <p class="missing-h">Te faltan (según tus objetivos)</p>
        <div class="grid">
          @for (m of plan().missing; track $index) {
            <a class="card missing" routerLink="/armario/nueva" [queryParams]="{ tipo: type(), subtipo: m.subtypeId, color: m.colorId }">
              <div class="info">
                <b>{{ typeName() }}{{ m.subtypeName ? ' · ' + m.subtypeName : '' }}</b>
                <div class="meta">
                  @if (m.colorName) { <span class="sw" [style.background]="m.colorHex"></span>{{ m.colorName }} · }
                  Falta · toca para añadirla al comprarla
                </div>
              </div>
            </a>
          }
        </div>
      }
      <a class="fab" routerLink="/armario/nueva" [queryParams]="{ tipo: type() }" aria-label="Añadir prenda">+</a>
    }
  `,
})
export class WardrobePage {
  protected readonly store = inject(Store);
  private readonly api = inject(Api);
  private readonly sanitizer = inject(DomSanitizer);

  /** Nivel de la pantalla, en la URL (`?cat=TOP&tipo=3`) para que «atrás» y volver desde una ficha conserven el sitio. */
  readonly cat = input<string | undefined>();
  readonly tipo = input<string | undefined>();

  protected readonly all = signal<GarmentSummary[]>([]);
  /** Prendas objetivo por tipo (suma de todas las filas de objetivo del tipo, con o sin subtipo). */
  private readonly targets = signal<TargetRow[]>([]);
  private readonly targetByType = computed(() => {
    const byType = new Map<number, number>();
    for (const r of this.targets()) byType.set(r.typeId, (byType.get(r.typeId) ?? 0) + r.desiredQty);
    return byType;
  });
  protected readonly q = signal('');
  protected readonly colorId = signal<number | null>(null);
  protected readonly conditionId = signal<number | null>(null);
  protected readonly sort = signal<'recent' | 'best' | 'worst'>('recent');
  protected readonly sheet = signal(false);
  protected readonly activeFilters = computed(
    () => [this.colorId(), this.conditionId()].filter((v) => v !== null).length,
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
        return { id, name, category, icon: typeIcon(name, category), count, target: this.targetByType().get(id) ?? 0, show: t.active || all.some((g) => g.typeId === id) };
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

  /** Prendas activas del armario, para el título. */
  protected readonly total = computed(() => this.tiles().reduce((n, c) => n + c.count, 0));

  protected clear(): void {
    this.colorId.set(null);
    this.conditionId.set(null);
  }

  protected readonly ofType = computed(() => this.all().filter((g) => g.typeId === this.type()));

  protected readonly hasTargets = computed(() => (this.targetByType().get(this.type() ?? -1) ?? 0) > 0);
  /** Qué prendas del tipo hacen falta para cumplir los objetivos y qué prendas deseadas faltan. */
  protected readonly plan = computed(() =>
    planType(this.targets().filter((r) => r.typeId === this.type()), this.ofType()),
  );

  protected readonly shown = computed(() => {
    const q = this.q().trim().toLowerCase();
    const [c, s] = [this.colorId(), this.conditionId()];
    const sort = this.sort();
    const list = this.ofType().filter(
      (g) =>
        g.status === 'ACTIVE' &&
        (c === null || g.primaryColorId === c || g.secondaryColorId === c) &&
        (s === null || g.conditionId === s) &&
        (!q || `${garmentTitle(g)} ${colorLabel(g)} ${g.notes ?? ''}`.toLowerCase().includes(q)),
    );
    let out = list;
    if (sort !== 'recent') {
      const sign = sort === 'best' ? 1 : -1; // rango 1 = mejor estado; el orden es estable y mantiene «más recientes» como desempate
      out = [...list].sort((a, b) => sign * (a.conditionRank - b.conditionRank));
    }
    if (!this.hasTargets()) return out;
    const needed = this.plan().needed; // necesarias primero; el orden elegido se mantiene dentro de cada grupo
    return [...out.filter((g) => needed.has(g.id)), ...out.filter((g) => !needed.has(g.id))];
  });

  /** Primera prenda no necesaria de la lista (donde va el separador); null si no hay separador que poner. */
  protected readonly firstSpareId = computed(() => {
    if (!this.hasTargets()) return null;
    const needed = this.plan().needed;
    const list = this.shown();
    return list.some((g) => needed.has(g.id)) ? (list.find((g) => !needed.has(g.id))?.id ?? null) : null;
  });

  constructor() {
    void this.load();
  }

  protected title = garmentTitle;
  protected color = colorLabel;
  protected acquired = (g: GarmentSummary) => (g.acquiredOn ?? '').split('-').reverse().join('/');
  protected reviewed = (g: GarmentSummary) => (g.lastReviewOn ? `Revisada ${g.lastReviewOn.split('-').reverse().join('/')}` : 'Sin revisiones');
  protected stars = (rank: unknown) => conditionStars(Number(rank));
  protected starsLabel = (rank: unknown) => conditionStarsLabel(Number(rank));
  protected pastLife = (g: GarmentSummary) => pastLifespan(g);
  protected action =(g: GarmentSummary) => actionTag(g, this.hasTargets() ? this.plan().needed.has(g.id) : null);
  protected due = (g: GarmentSummary) => needsReview(g);

  private async load(): Promise<void> {
    try {
      const [garments, targets] = await Promise.all([this.api.bridge.listGarments(), this.api.bridge.listTargets()]);
      this.all.set(garments);
      this.targets.set(targets);
    } catch (e) {
      this.store.notify(errorMessage(e), true);
    }
  }
}
