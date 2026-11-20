import { Component, input, signal } from '@angular/core';
import { Bucket, percent } from './stats-utils';

interface Tip { x: number; y: number; value: string; label: string; }

/** Tooltip compartido por las gráficas: sigue al puntero y, con el teclado, aparece sobre la marca enfocada. */
class TipState {
  readonly tip = signal<Tip | null>(null);

  move(e: PointerEvent, value: string, label: string): void {
    this.tip.set({ x: e.clientX + 14, y: e.clientY - 44, value, label });
  }

  focus(e: FocusEvent, value: string, label: string): void {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    this.tip.set({ x: r.left + Math.min(r.width, 160), y: r.top - 40, value, label });
  }

  hide(): void {
    this.tip.set(null);
  }
}

const TIP_STYLES = `
  .tip { position: fixed; z-index: 10; pointer-events: none; background: var(--surface); color: var(--text); border: 1px solid var(--border); border-radius: 8px; padding: 6px 10px; box-shadow: 0 4px 14px rgba(0,0,0,.18); font-size: 13px; white-space: nowrap; }
  .tip b { font-size: 15px; margin-right: 6px; }
  .tip span { color: var(--muted); }
`;

const label = (b: Bucket) => (b.note ? `${b.label} (${b.note})` : b.label);

/** Barras horizontales de un solo tono, ya ordenadas: nombre · barra · valor en la punta. */
@Component({
  selector: 'app-bar-list',
  styles: `
    ${TIP_STYLES}
    ul { list-style: none; margin: 0; padding: 0; }
    li { display: grid; grid-template-columns: minmax(90px, 36%) 1fr; align-items: center; gap: 10px; padding: 3px 4px; border-radius: 6px; }
    li:hover, li:focus-visible { background: color-mix(in srgb, var(--series-1) 9%, transparent); outline: none; }
    li:focus-visible { box-shadow: 0 0 0 2px var(--series-1); }
    .name { color: var(--text); font-size: 14px; display: flex; align-items: center; gap: 7px; min-width: 0; }
    .name > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .sw { flex: none; width: 12px; height: 12px; border-radius: 50%; box-shadow: 0 0 0 1px var(--axis); }
    .track { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .bar { height: 16px; border-radius: 0 4px 4px 0; background: var(--series-1); min-width: 2px; }
    .val { color: var(--text); font-size: 13px; font-variant-numeric: tabular-nums; }
  `,
  template: `
    <ul [attr.aria-label]="title()">
      @for (b of items(); track b.key) {
        <li tabindex="0" [attr.aria-label]="aria(b)"
            (pointermove)="t.move($event, '' + b.count, tipLabel(b))" (pointerleave)="t.hide()"
            (focus)="t.focus($event, '' + b.count, tipLabel(b))" (blur)="t.hide()">
          <span class="name">
            @if (b.swatch) { <i class="sw" [style.background]="b.swatch"></i> }
            <span>{{ b.label }}@if (b.note) { <small class="muted"> · {{ b.note }}</small> }</span>
          </span>
          <span class="track">
            <span class="bar" [style.width.%]="width(b)"></span>
            <span class="val">{{ b.count }}</span>
          </span>
        </li>
      }
    </ul>
    @if (t.tip(); as tip) {
      <div class="tip" role="tooltip" [style.left.px]="tip.x" [style.top.px]="tip.y"><b>{{ tip.value }}</b><span>{{ tip.label }}</span></div>
    }
  `,
})
export class BarList {
  readonly items = input.required<Bucket[]>();
  readonly title = input('');
  /** Total del conjunto (no solo de lo mostrado) para calcular el porcentaje. */
  readonly total = input(0);
  protected readonly t = new TipState();

  protected width(b: Bucket): number {
    const max = Math.max(1, ...this.items().map((x) => x.count));
    return Math.max(b.count ? 1 : 0, (b.count / max) * 80);
  }

  protected tipLabel(b: Bucket): string {
    return `${label(b)} · ${percent(b.count, this.total())} %`;
  }

  protected aria(b: Bucket): string {
    return `${label(b)}: ${b.count} prendas (${percent(b.count, this.total())} %)`;
  }
}

/** Columnas verticales para una serie ordenada en el tiempo; el valor va sobre la columna. */
@Component({
  selector: 'app-columns',
  styles: `
    ${TIP_STYLES}
    .wrap { overflow-x: auto; padding-bottom: 2px; }
    .plot { display: flex; align-items: flex-end; height: 190px; border-bottom: 1px solid var(--axis); min-width: min-content; }
    .slot { flex: 1 0 44px; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; border-radius: 6px 6px 0 0; }
    .slot:hover, .slot:focus-visible { background: color-mix(in srgb, var(--series-1) 9%, transparent); outline: none; }
    .slot:focus-visible { box-shadow: 0 0 0 2px var(--series-1); }
    .v { font-size: 12px; color: var(--text); font-variant-numeric: tabular-nums; margin-bottom: 3px; }
    .col { width: 24px; max-width: 60%; background: var(--series-1); border-radius: 4px 4px 0 0; }
    .xs { display: flex; min-width: min-content; }
    .xs span { flex: 1 0 44px; text-align: center; font-size: 12px; color: var(--faint); padding-top: 4px; }
  `,
  template: `
    <div class="wrap">
      <div class="plot" role="group" [attr.aria-label]="title()">
        @for (b of items(); track b.key) {
          <div class="slot" tabindex="0" [attr.aria-label]="b.label + ': ' + b.count + ' prendas'"
               (pointermove)="t.move($event, '' + b.count, b.label + ' · ' + pct(b) + ' %')" (pointerleave)="t.hide()"
               (focus)="t.focus($event, '' + b.count, b.label + ' · ' + pct(b) + ' %')" (blur)="t.hide()">
            @if (b.count) { <span class="v">{{ b.count }}</span> }
            <span class="col" [style.height.px]="height(b)"></span>
          </div>
        }
      </div>
      <div class="xs" aria-hidden="true">@for (b of items(); track b.key) { <span>{{ b.label }}</span> }</div>
    </div>
    @if (t.tip(); as tip) {
      <div class="tip" role="tooltip" [style.left.px]="tip.x" [style.top.px]="tip.y"><b>{{ tip.value }}</b><span>{{ tip.label }}</span></div>
    }
  `,
})
export class Columns {
  readonly items = input.required<Bucket[]>();
  readonly title = input('');
  protected readonly t = new TipState();

  protected total(): number {
    return this.items().reduce((s, b) => s + b.count, 0);
  }

  protected pct(b: Bucket): number {
    return percent(b.count, this.total());
  }

  protected height(b: Bucket): number {
    const max = Math.max(1, ...this.items().map((x) => x.count));
    return b.count ? Math.max(3, (b.count / max) * 140) : 0;
  }
}
