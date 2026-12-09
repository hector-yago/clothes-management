import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { Api, Category, TargetRow, errorMessage } from '../api';
import { Store } from '../store';
import { subtypeIcon, typeIcon } from '../type-icons';
import { LIGHT_LABEL, haveTone, light, shoppingText, targetName, toBuy } from '../targets-utils';

/** Una línea editable: un subtipo, o un tipo sin subtipos (o el objetivo general de un tipo con subtipos). */
export interface TargetEntry { key: string; typeId: number; subtypeId: number | null; name: string; icon: string; row: TargetRow | null; }
export interface TargetGroup { typeId: number; category: Category; name: string; icon: string; entries: TargetEntry[]; desired: number; have: number; leaf: boolean; }

/** Categorías de la pantalla: texto e icono, en el orden en que se muestran. */
export const CATEGORY_TILES: { value: Category; label: string; icon: string }[] = [
  { value: 'TOP', label: 'Parte de arriba', icon: '👕' },
  { value: 'OUTERWEAR', label: 'Prendas de abrigo', icon: '🧥' },
  { value: 'UNDERWEAR', label: 'Ropa interior', icon: '🩲' },
  { value: 'FOOTWEAR', label: 'Calzado', icon: '👟' },
  { value: 'ACCESSORY', label: 'Complementos', icon: '🧣' },
  { value: 'BOTTOM', label: 'Partes de abajo', icon: '👖' },
  { value: 'PAJAMAS', label: 'Pijamas', icon: '🌙' },
  { value: 'SPORT', label: 'Deportiva', icon: '🏃' },
  { value: 'OTHER', label: 'Otros', icon: '📦' },
];

@Component({
  selector: 'app-targets',
  imports: [NgTemplateOutlet],
  styles: `
    .card { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 14px; margin-top: 16px; }
    .grp { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; margin-bottom: 8px; }
    .head { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 0 14px; width: 100%; box-sizing: border-box; background: none; border: 0; color: var(--text); font: inherit; text-align: left; cursor: pointer; }
    .head .chev { width: 16px; color: var(--muted); }
    .head .name { flex: 1; font-weight: 600; }
    .head .sum { color: var(--muted); font-size: 14px; white-space: nowrap; }
    .line { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 0 14px; border-top: 1px solid var(--border); }
    .line .name { flex: 1; }
    .line .sub { padding-left: 26px; }
    .tico { display: inline-block; width: 1.6em; text-align: center; margin-right: 4px; }
    .leaf .line { border-top: 0; }
    .stepper { display: flex; align-items: center; gap: 6px; }
    .stepper button { width: 44px; height: 44px; border: 1px solid var(--border); background: var(--surface); color: var(--text); border-radius: 8px; font-size: 20px; cursor: pointer; }
    .stepper button:disabled { opacity: 0.4; cursor: default; }
    .stepper input { width: 56px; height: 44px; text-align: center; box-sizing: border-box; font: inherit; }
    .pill { padding: 2px 10px; border-radius: 99px; font-size: 13px; border: 1px solid currentColor; white-space: nowrap; }
    .ok { color: var(--ok); } .warn { color: var(--warn); } .bad { color: var(--danger); }
    .cats { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin-bottom: 8px; }
    @media (min-width: 600px) { .cats { grid-template-columns: repeat(4, 1fr); } }
    .cat { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; min-height: 96px; padding: 10px 6px; text-align: center; background: var(--surface); border: 1px solid var(--border); border-radius: 10px; color: var(--text); font: inherit; cursor: pointer; }
    .cat .ico { font-size: 28px; line-height: 1; }
    .cat .lbl { font-weight: 600; }
    .cat .sum { color: var(--muted); font-size: 13px; }
    ul { margin: 8px 0; padding-left: 20px; }
  `,
  template: `
    <h2>Prendas deseadas</h2>
    @if (!category()) {
      <div class="cats">
        @for (c of tiles(); track c.value) {
          <button type="button" class="cat" (click)="pick(c.value)">
            <span class="ico" aria-hidden="true">{{ c.icon }}</span>
            <span class="lbl">{{ c.label }}</span>
            <span class="sum"><span [class]="tone(c.have, c.desired)">tengo <b>{{ c.have }}</b></span> · quiero {{ c.desired }}</span>
          </button>
        }
      </div>
    } @else {
      <div class="row">
        <button class="btn sm" type="button" (click)="pick(null)">← Categorías</button>
        <b>{{ categoryLabel() }}</b>
      </div>
      <div class="row">
        <button class="btn sm" (click)="toggleAll(true)">Abrir todo</button>
        <button class="btn sm" (click)="toggleAll(false)">Cerrar todo</button>
      </div>
    }

    @for (g of visibleGroups(); track g.typeId) {
      <section class="grp" [class.leaf]="g.leaf">
        @if (g.leaf) {
          @let e = g.entries[0];
          <div class="line">
            <span class="name"><span class="tico" aria-hidden="true" [innerHTML]="ico(g.icon)"></span><b>{{ g.name }}</b> @if (e.row) { <span class="muted">· <span [class]="tone(e.row.have, e.row.desiredQty)">tengo <b>{{ e.row.have }}</b></span></span> }</span>
            <ng-container *ngTemplateOutlet="stepper; context: { e: e }" />
          </div>
        } @else {
          <button class="head" type="button" [attr.aria-expanded]="isOpen(g.typeId)" (click)="toggle(g.typeId)">
            <span class="chev" aria-hidden="true">{{ isOpen(g.typeId) ? '▾' : '▸' }}</span>
            <span class="name"><span class="tico" aria-hidden="true" [innerHTML]="ico(g.icon)"></span>{{ g.name }}</span>
            <span class="sum"><span [class]="tone(g.have, g.desired)">tengo <b>{{ g.have }}</b></span> · quiero {{ g.desired }}</span>
          </button>
          @if (isOpen(g.typeId)) {
            @for (e of g.entries; track e.key) {
              <div class="line">
                <span class="name sub"><span class="tico" aria-hidden="true" [innerHTML]="ico(e.icon)"></span>{{ e.name }} @if (e.row) { <span class="muted">· <span [class]="tone(e.row.have, e.row.desiredQty)">tengo <b>{{ e.row.have }}</b></span></span> }</span>
                <ng-container *ngTemplateOutlet="stepper; context: { e: e }" />
              </div>
            }
          }
        }
      </section>
    } @empty {
      @if (category()) { <p class="muted">No hay tipos de prenda en esta categoría.</p> }
    }

    <ng-template #stepper let-e="e">
      <span class="stepper">
        <button type="button" [attr.aria-label]="'Quitar una de ' + e.name" [disabled]="qty(e) <= 0 || busy()" (click)="step(e, -1)">−</button>
        <input type="number" inputmode="numeric" min="0" max="999" [attr.aria-label]="'Objetivo de ' + e.name" [value]="qty(e)" (change)="setQty(e, $any($event.target).valueAsNumber)" />
        <button type="button" [attr.aria-label]="'Añadir una de ' + e.name" [disabled]="qty(e) >= 999 || busy()" (click)="step(e, 1)">+</button>
      </span>
    </ng-template>

    @if (!category()) {
    <div class="card">
      <h3 style="margin-top: 0">Lista de compra</h3>
      @if (buy().length) {
        <p>Te faltan <b>{{ totalMissing() }}</b> prendas en {{ buy().length }} {{ buy().length === 1 ? 'concepto' : 'conceptos' }}:</p>
        <ul>
          @for (r of buy(); track r.id) { <li>{{ name(r) }}: <b>{{ r.missing }}</b> <span class="pill" [class]="'pill ' + light_(r)">{{ labels[light_(r)] }}</span></li> }
        </ul>
        <div class="row">
          <button class="btn" (click)="copy()">Copiar</button>
          @if (canShare) { <button class="btn" (click)="share()">Compartir…</button> }
          <button class="btn" (click)="exportCsv()">Exportar CSV…</button>
        </div>
      } @else {
        <p class="muted">{{ rows().length ? 'No te falta nada: todos los objetivos están cubiertos.' : 'Define objetivos para ver qué comprar.' }}</p>
      }
    </div>
    }
  `,
})
export class TargetsPage {
  protected readonly store = inject(Store);
  private readonly api = inject(Api);

  protected readonly rows = signal<TargetRow[]>([]);
  protected readonly busy = signal(false);
  private readonly open = signal<ReadonlySet<number>>(new Set());
  protected readonly buy = computed(() => toBuy(this.rows()));
  protected readonly totalMissing = computed(() => this.buy().reduce((n, r) => n + r.missing, 0));
  protected readonly labels = LIGHT_LABEL;
  protected readonly canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  protected readonly name = targetName;
  protected readonly tone = haveTone;
  private readonly sanitizer = inject(DomSanitizer);
  /** Los SVG de `type-icons.ts` son constantes del código (no datos del usuario), así que se marcan de confianza; el emoji va como texto. */
  protected ico = (icon: string): string | SafeHtml => (icon.startsWith('<svg') ? this.sanitizer.bypassSecurityTrustHtml(icon) : icon);
  protected readonly light_ = (r: TargetRow) => light(r.have, r.desiredQty);

  /** Todos los tipos activos (y los que ya tengan objetivo) con sus subtipos, tengan o no objetivo. */
  protected readonly groups = computed<TargetGroup[]>(() => {
    const rows = this.rows();
    const { types, subtypes } = this.store.lookups();
    const find = (typeId: number, subtypeId: number | null) => rows.find((r) => r.typeId === typeId && r.subtypeId === subtypeId) ?? null;
    const out: TargetGroup[] = [];
    for (const t of types) {
      const typeId = t.id as number;
      const typeRows = rows.filter((r) => r.typeId === typeId);
      if (!t.active && !typeRows.length) continue;
      const subs = subtypes.filter((s) => s['typeId'] === typeId && (s.active || find(typeId, s.id as number)));
      const name = String(t['name']);
      const category = (t['category'] as Category) ?? 'OTHER';
      const entries: TargetEntry[] = subs.map((s) => ({
        key: typeId + '-' + s.id, typeId, subtypeId: s.id as number, name: String(s['name']), icon: subtypeIcon(String(s['name']), name, category), row: find(typeId, s.id as number),
      }));
      const general = find(typeId, null);
      if (!subs.length || general) entries.unshift({ key: typeId + '-', typeId, subtypeId: null, name: subs.length ? 'General (sin subtipo)' : name, icon: typeIcon(name, category), row: general });
      out.push({
        typeId, name, icon: typeIcon(name, category), category, entries, leaf: !subs.length,
        desired: typeRows.reduce((n, r) => n + r.desiredQty, 0), have: typeRows.reduce((n, r) => n + r.have, 0),
      });
    }
    return out;
  });

  protected readonly category = signal<Category | null>(null);
  protected readonly visibleGroups = computed(() => {
    const c = this.category();
    return c ? this.groups().filter((g) => g.category === c) : [];
  });
  protected readonly categoryLabel = computed(() => CATEGORY_TILES.find((c) => c.value === this.category())?.label ?? '');
  /** Las ocho categorías siempre; «Otros» solo si hay tipos sin categoría conocida. */
  protected readonly tiles = computed(() => {
    const groups = this.groups();
    return CATEGORY_TILES.filter((c) => c.value !== 'OTHER' || groups.some((g) => g.category === 'OTHER')).map((c) => {
      const gs = groups.filter((g) => g.category === c.value);
      return { ...c, desired: gs.reduce((n, g) => n + g.desired, 0), have: gs.reduce((n, g) => n + g.have, 0) };
    });
  });

  constructor() {
    void this.load();
  }

  protected pick(c: Category | null): void {
    this.category.set(c);
    this.open.set(new Set());
  }

  protected isOpen = (typeId: number) => this.open().has(typeId);
  protected toggle(typeId: number): void {
    const s = new Set(this.open());
    if (!s.delete(typeId)) s.add(typeId);
    this.open.set(s);
  }
  protected toggleAll(openAll: boolean): void {
    this.open.set(openAll ? new Set(this.visibleGroups().filter((g) => !g.leaf).map((g) => g.typeId)) : new Set());
  }

  protected qty = (e: TargetEntry) => e.row?.desiredQty ?? 0;

  protected async step(e: TargetEntry, delta: number): Promise<void> {
    await this.setQty(e, this.qty(e) + delta);
  }

  /** Crea el objetivo si no existía; si existe, cambia su cantidad. Recarga también al fallar. */
  protected async setQty(e: TargetEntry, qty: number): Promise<void> {
    await this.run(async () => {
      try {
        if (e.row) await this.api.bridge.setTargetQty(e.row.id, qty);
        else if (qty > 0) await this.api.bridge.addTarget({ typeId: e.typeId, subtypeId: e.subtypeId, desiredQty: qty });
      } finally {
        await this.load(); // la casilla vuelve al valor guardado si falla
      }
    });
  }

  protected async copy(): Promise<void> {
    await this.run(async () => {
      await navigator.clipboard.writeText(shoppingText(this.rows()));
      this.store.notify('Lista copiada al portapapeles.');
    });
  }

  protected async share(): Promise<void> {
    try {
      await navigator.share({ title: 'Lista de compra', text: shoppingText(this.rows()) });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) this.store.notify(errorMessage(e), true);
    }
  }

  protected async exportCsv(): Promise<void> {
    await this.run(async () => {
      const r = await this.api.bridge.exportShoppingCsv();
      if (r) this.store.notify(`Lista exportada (${r.count} conceptos).`);
    });
  }

  private async load(): Promise<void> {
    this.rows.set(await this.api.bridge.listTargets());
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
