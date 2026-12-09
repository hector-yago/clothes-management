import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Api, TargetRow, errorMessage } from '../api';
import { Store } from '../store';
import { LIGHT_LABEL, light, shoppingText, targetName, toBuy } from '../targets-utils';

/** Una línea editable: un subtipo, o un tipo sin subtipos (o el objetivo general de un tipo con subtipos). */
export interface TargetEntry { key: string; typeId: number; subtypeId: number | null; name: string; row: TargetRow | null; }
export interface TargetGroup { typeId: number; name: string; entries: TargetEntry[]; desired: number; have: number; leaf: boolean; }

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
    .leaf .line { border-top: 0; }
    .stepper { display: flex; align-items: center; gap: 6px; }
    .stepper button { width: 44px; height: 44px; border: 1px solid var(--border); background: var(--surface); color: var(--text); border-radius: 8px; font-size: 20px; cursor: pointer; }
    .stepper button:disabled { opacity: 0.4; cursor: default; }
    .stepper input { width: 56px; height: 44px; text-align: center; box-sizing: border-box; font: inherit; }
    .pill { padding: 2px 10px; border-radius: 99px; font-size: 13px; border: 1px solid currentColor; white-space: nowrap; }
    .ok { color: var(--ok); } .warn { color: var(--warn); } .bad { color: var(--danger); }
    ul { margin: 8px 0; padding-left: 20px; }
  `,
  template: `
    <h2>Objetivos / Compras</h2>
    <p class="muted">
      Cuántas prendas quieres de cada tipo y subtipo. Toca un tipo para abrirlo o cerrarlo; cambia la cantidad con
      − y + o tocando el número. «Tengo» cuenta las prendas activas en estado utilizable.
    </p>
    <div class="row">
      <button class="btn sm" (click)="toggleAll(true)">Abrir todo</button>
      <button class="btn sm" (click)="toggleAll(false)">Cerrar todo</button>
    </div>

    @for (g of groups(); track g.typeId) {
      <section class="grp" [class.leaf]="g.leaf">
        @if (g.leaf) {
          @let e = g.entries[0];
          <div class="line">
            <span class="name"><b>{{ g.name }}</b> @if (e.row) { <span class="muted">· tengo {{ e.row.have }}</span> }</span>
            <ng-container *ngTemplateOutlet="stepper; context: { e: e }" />
          </div>
        } @else {
          <button class="head" type="button" [attr.aria-expanded]="isOpen(g.typeId)" (click)="toggle(g.typeId)">
            <span class="chev" aria-hidden="true">{{ isOpen(g.typeId) ? '▾' : '▸' }}</span>
            <span class="name">{{ g.name }}</span>
            <span class="sum">tengo {{ g.have }} · quiero {{ g.desired }}</span>
          </button>
          @if (isOpen(g.typeId)) {
            @for (e of g.entries; track e.key) {
              <div class="line">
                <span class="name sub">{{ e.name }} @if (e.row) { <span class="muted">· tengo {{ e.row.have }}</span> }</span>
                <ng-container *ngTemplateOutlet="stepper; context: { e: e }" />
              </div>
            }
          }
        }
      </section>
    } @empty {
      <p class="muted">No hay tipos de prenda.</p>
    }

    <ng-template #stepper let-e="e">
      <span class="stepper">
        <button type="button" [attr.aria-label]="'Quitar una de ' + e.name" [disabled]="qty(e) <= 0 || busy()" (click)="step(e, -1)">−</button>
        <input type="number" inputmode="numeric" min="0" max="999" [attr.aria-label]="'Objetivo de ' + e.name" [value]="qty(e)" (change)="setQty(e, $any($event.target).valueAsNumber)" />
        <button type="button" [attr.aria-label]="'Añadir una de ' + e.name" [disabled]="qty(e) >= 999 || busy()" (click)="step(e, 1)">+</button>
      </span>
    </ng-template>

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
      const entries: TargetEntry[] = subs.map((s) => ({
        key: typeId + '-' + s.id, typeId, subtypeId: s.id as number, name: String(s['name']), row: find(typeId, s.id as number),
      }));
      const general = find(typeId, null);
      if (!subs.length || general) entries.unshift({ key: typeId + '-', typeId, subtypeId: null, name: subs.length ? 'General (sin subtipo)' : name, row: general });
      out.push({
        typeId, name, entries, leaf: !subs.length,
        desired: typeRows.reduce((n, r) => n + r.desiredQty, 0), have: typeRows.reduce((n, r) => n + r.have, 0),
      });
    }
    return out;
  });

  constructor() {
    void this.load();
  }

  protected isOpen = (typeId: number) => this.open().has(typeId);
  protected toggle(typeId: number): void {
    const s = new Set(this.open());
    if (!s.delete(typeId)) s.add(typeId);
    this.open.set(s);
  }
  protected toggleAll(openAll: boolean): void {
    this.open.set(openAll ? new Set(this.groups().filter((g) => !g.leaf).map((g) => g.typeId)) : new Set());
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
