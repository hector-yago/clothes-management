import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, TargetInput, TargetRow, errorMessage } from '../api';
import { Store } from '../store';
import { LIGHT_LABEL, light, shoppingText, targetName, toBuy } from '../targets-utils';

@Component({
  selector: 'app-targets',
  imports: [FormsModule],
  styles: `
    .card { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 14px; margin-top: 16px; }
    td.num, th.num { text-align: right; width: 1%; white-space: nowrap; }
    td input[type='number'] { width: 80px; text-align: right; }
    .row input[type='number'] { width: 120px; }
    td input[type='number'] { min-width: 72px; }
    .pill { padding: 2px 10px; border-radius: 99px; font-size: 13px; border: 1px solid currentColor; white-space: nowrap; }
    .ok { color: var(--ok); } .warn { color: var(--warn); } .bad { color: var(--danger); }
    ul { margin: 8px 0; padding-left: 20px; }
  `,
  template: `
    <h2>Objetivos / Compras</h2>
    <p class="muted">
      «Tengo» cuenta las prendas activas en estado utilizable. Un objetivo de tipo cuenta todas las del tipo;
      uno de subtipo, solo las de ese subtipo.
    </p>

    <div class="row">
      <select aria-label="Tipo" [(ngModel)]="form.typeId" (ngModelChange)="form.subtypeId = null">
        <option [ngValue]="null">Tipo…</option>
        @for (t of activeTypes(); track t.id) { <option [ngValue]="t.id">{{ t['name'] }}</option> }
      </select>
      <select aria-label="Subtipo" [(ngModel)]="form.subtypeId">
        <option [ngValue]="null">Todos los subtipos</option>
        @for (s of subtypes(); track s.id) { <option [ngValue]="s.id">{{ s['name'] }}</option> }
      </select>
      <input type="number" min="0" max="999" aria-label="Cantidad objetivo" placeholder="Cantidad" [(ngModel)]="form.desiredQty" />
      <button class="btn pri" (click)="add()">+ Añadir objetivo</button>
    </div>

    <div class="scroll"><table>
      <thead>
        <tr>
          <th>Tipo</th><th class="num">Objetivo</th><th class="num">Tengo</th>
          <th class="num">En mal estado</th><th class="num">Faltan</th><th>Situación</th><th></th>
        </tr>
      </thead>
      <tbody>
        @for (r of rows(); track r.id) {
          @let l = light_(r);
          <tr>
            <td>{{ name(r) }}</td>
            <td class="num">
              <input type="number" min="0" max="999" [attr.aria-label]="'Objetivo de ' + name(r)" [value]="r.desiredQty" (change)="setQty(r, $any($event.target).valueAsNumber)" />
            </td>
            <td class="num">{{ r.have }}</td>
            <td class="num">{{ r.unusable }}</td>
            <td class="num"><b [class]="l">{{ r.missing }}</b></td>
            <td><span class="pill" [class]="'pill ' + l">{{ labels[l] }}</span></td>
            <td class="num"><button class="btn sm danger" (click)="remove(r)">Quitar</button></td>
          </tr>
        } @empty {
          <tr><td colspan="7" class="muted">Aún no hay objetivos: añade cuántas prendas de cada tipo deberías tener.</td></tr>
        }
      </tbody>
    </table></div>

    <div class="card">
      <h3 style="margin-top: 0">Lista de compra</h3>
      @if (buy().length) {
        <p>Te faltan <b>{{ totalMissing() }}</b> prendas en {{ buy().length }} {{ buy().length === 1 ? 'concepto' : 'conceptos' }}:</p>
        <ul>
          @for (r of buy(); track r.id) { <li>{{ name(r) }}: <b>{{ r.missing }}</b></li> }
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
  protected readonly buy = computed(() => toBuy(this.rows()));
  protected readonly totalMissing = computed(() => this.buy().reduce((n, r) => n + r.missing, 0));
  protected form: TargetInput = { typeId: null, subtypeId: null, desiredQty: null };
  protected readonly labels = LIGHT_LABEL;
  protected readonly canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  protected readonly name = targetName;
  protected readonly light_ = (r: TargetRow) => light(r.have, r.desiredQty);

  constructor() {
    void this.load();
  }

  protected activeTypes = () => this.store.lookups().types.filter((t) => t.active);
  protected subtypes = () =>
    this.store.lookups().subtypes.filter((s) => s.active && s['typeId'] === this.form.typeId);

  protected async add(): Promise<void> {
    await this.run(async () => {
      await this.api.bridge.addTarget(this.form);
      this.form = { typeId: null, subtypeId: null, desiredQty: null };
      await this.load();
      this.store.notify('Objetivo añadido.');
    });
  }

  protected async setQty(r: TargetRow, qty: number): Promise<void> {
    await this.run(async () => {
      try {
        await this.api.bridge.setTargetQty(r.id, qty);
      } finally {
        await this.load(); // también al fallar: la casilla vuelve al valor guardado
      }
    });
  }

  protected async remove(r: TargetRow): Promise<void> {
    if (!confirm(`¿Quitar el objetivo de «${this.name(r)}»?`)) return;
    await this.run(async () => {
      await this.api.bridge.removeTarget(r.id);
      await this.load();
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
    try {
      await fn();
    } catch (e) {
      this.store.notify(errorMessage(e), true);
    }
  }
}
