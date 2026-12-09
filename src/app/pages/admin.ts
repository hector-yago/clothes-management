import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, CatalogRow, errorMessage } from '../api';
import { Store } from '../store';
import { CATALOGS, CatalogDef, Col, Opt } from './admin-catalogs';

type Draft = CatalogRow;

@Component({
  selector: 'app-admin',
  imports: [FormsModule],
  styles: `
    .tabs { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 16px; }
    .sw { display: inline-block; width: 14px; height: 14px; border-radius: 4px; border: 1px solid var(--border); vertical-align: -2px; margin-right: 6px; }
    tr.off td { color: var(--muted); }
    tr.edit td { background: color-mix(in srgb, var(--accent) 8%, transparent); }
    td.act { white-space: nowrap; text-align: right; }
    td input[type='text'], td select { width: 100%; min-width: 120px; }
    td.act .btn + .btn { margin-left: 6px; }
    td input[type='number'] { width: 80px; }
  `,
  template: `
    <h2>Administración de desplegables</h2>
    <div class="tabs" role="tablist">
      @for (c of defs; track c.key) {
        <button class="btn" role="tab" [class.pri]="c.key === def().key" [attr.aria-selected]="c.key === def().key" (click)="select(c)">{{ c.label }}</button>
      }
    </div>
    <div class="row">
      <button class="btn pri" (click)="add()" [disabled]="!!draft()">+ Añadir</button>
      <input type="search" placeholder="Filtrar por nombre…" aria-label="Filtrar" [ngModel]="filter()" (ngModelChange)="filter.set($event)" />
      <label><input type="checkbox" [ngModel]="showInactive()" (ngModelChange)="showInactive.set($event)" /> Mostrar inactivos</label>
      <span class="muted">Un valor en uso solo se puede desactivar, no borrar.</span>
    </div>
    <div class="scroll"><table>
      <thead>
        <tr>
          @for (c of def().cols; track c.key) { <th>{{ c.label }}</th> }
          <th>En uso</th><th>Activo</th><th></th>
        </tr>
      </thead>
      <tbody>
        @for (r of displayRows(); track r.id) {
          @let d = draft();
          @if (d && d.id === r.id) {
            <tr class="edit">
              @for (c of def().cols; track c.key) {
                <td>
                  @switch (c.kind) {
                    @case ('bool') { <input type="checkbox" [attr.aria-label]="c.label" [(ngModel)]="d[c.key]" /> }
                    @case ('int') { <input type="number" [attr.aria-label]="c.label" [(ngModel)]="d[c.key]" /> }
                    @case ('color') { <input type="color" [attr.aria-label]="c.label" [(ngModel)]="d[c.key]" /> }
                    @case ('text') { <input type="text" maxlength="60" [attr.aria-label]="c.label" [(ngModel)]="d[c.key]" /> }
                    @default {
                      <select [attr.aria-label]="c.label" [(ngModel)]="d[c.key]">
                        <option [ngValue]="null">{{ c.required ? 'Elige…' : '—' }}</option>
                        @for (o of options(c); track o.value) { <option [ngValue]="o.value">{{ o.label }}</option> }
                      </select>
                    }
                  }
                </td>
              }
              <td>{{ r.inUse }}</td>
              <td><input type="checkbox" aria-label="Activo" [(ngModel)]="d.active" /></td>
              <td class="act">
                <button class="btn sm pri" (click)="save()">Guardar</button>
                <button class="btn sm" (click)="cancel()">Cancelar</button>
              </td>
            </tr>
          } @else {
            <tr [class.off]="!r.active">
              @for (c of def().cols; track c.key) { <td>{{ display(c, r) }}@if (c.kind === 'color') { <span class="sw" [style.background]="r[c.key]"></span> }</td> }
              <td>{{ r.inUse }}</td>
              <td>{{ r.active ? '✔' : '—' }}</td>
              <td class="act">
                <button class="btn sm" (click)="edit(r)" [disabled]="!!draft()">Editar</button>
                <button class="btn sm" (click)="toggle(r)" [disabled]="!!draft()">{{ r.active ? 'Desactivar' : 'Activar' }}</button>
                <button class="btn sm danger" (click)="remove(r)" [disabled]="!!draft() || r.inUse > 0" [attr.title]="r.inUse > 0 ? 'En uso: desactívalo' : null">Borrar</button>
              </td>
            </tr>
          }
        } @empty {
          <tr><td [attr.colspan]="def().cols.length + 3" class="muted">Sin elementos.</td></tr>
        }
      </tbody>
    </table></div>
  `,
})
export class AdminPage {
  private readonly api = inject(Api);
  private readonly store = inject(Store);

  protected readonly defs = CATALOGS;
  protected readonly def = signal<CatalogDef>(CATALOGS[0]);
  protected readonly rows = signal<CatalogRow[]>([]);
  protected readonly draft = signal<Draft | null>(null);
  protected readonly filter = signal('');
  protected readonly showInactive = signal(true);
  private readonly refOptions = signal<Opt[]>([]);

  protected readonly displayRows = computed(() => {
    const q = this.filter().trim().toLowerCase();
    const list = this.rows().filter(
      (r) => (this.showInactive() || r.active) && (!q || String(r['name']).toLowerCase().includes(q)),
    );
    const d = this.draft();
    return d && d.id === null ? [d, ...list] : list;
  });

  constructor() {
    void this.load();
  }

  protected options(c: Col): Opt[] {
    return c.kind === 'ref' ? this.refOptions() : (c.options ?? []);
  }

  protected display(c: Col, r: CatalogRow): string {
    const v = r[c.key];
    if (c.kind === 'bool') return v ? '✔' : '';
    if (v === null || v === undefined || v === '') return '—';
    if (c.kind === 'enum' || c.kind === 'ref') return this.options(c).find((o) => o.value === v)?.label ?? String(v);
    return String(v);
  }

  protected select(c: CatalogDef): void {
    this.def.set(c);
    this.draft.set(null);
    this.filter.set('');
    void this.load();
  }

  protected add(): void {
    const d: Draft = { id: null, active: true, inUse: 0 };
    for (const c of this.def().cols) d[c.key] = c.default ?? (c.kind === 'bool' ? false : null);
    this.draft.set(d);
  }

  protected edit(r: CatalogRow): void {
    this.draft.set({ ...r });
  }

  protected cancel(): void {
    this.draft.set(null);
  }

  protected async save(): Promise<void> {
    const d = this.draft();
    if (!d) return;
    await this.run(async () => {
      await this.api.bridge.saveCatalogItem(this.def().key, d);
      this.draft.set(null);
      await this.load();
      await this.store.loadLookups();
      this.store.notify('Guardado.');
    });
  }

  protected async toggle(r: CatalogRow): Promise<void> {
    await this.run(async () => {
      await this.api.bridge.saveCatalogItem(this.def().key, { ...r, active: !r.active });
      await this.load();
      await this.store.loadLookups();
    });
  }

  protected async remove(r: CatalogRow): Promise<void> {
    if (r.id === null || !confirm(`¿Borrar «${r['name']}»?`)) return;
    await this.run(async () => {
      await this.api.bridge.removeCatalogItem(this.def().key, r.id as number);
      await this.load();
      await this.store.loadLookups();
      this.store.notify('Borrado.');
    });
  }

  private async load(): Promise<void> {
    await this.run(async () => {
      const def = this.def();
      const ref = def.cols.find((c) => c.kind === 'ref');
      if (ref?.refTo) {
        const list = await this.api.bridge.listCatalog(ref.refTo);
        this.refOptions.set(list.map((t) => ({ value: t.id as number, label: String(t['name']) })));
      }
      const rows = await this.api.bridge.listCatalog(def.key);
      if (def.key === this.def().key) this.rows.set(rows);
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
