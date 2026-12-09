import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Api, Category, GarmentSummary, errorMessage } from '../api';
import { CATEGORY_LABEL, Reason, Verdict, VERDICT_LABEL, WEIGHTS, evaluate, suggest } from '../advisor/rules';
import { colorLabel, garmentTitle } from '../garment-utils';
import { Photo } from '../photo';
import { Store } from '../store';

const MAX_ITEMS = 5;
const ICON: Record<Reason['kind'], string> = { ok: '✔', warn: '⚠', bad: '✖' };
const toneOf = (v: Verdict): 'ok' | 'warn' | 'bad' => ({ MATCH: 'ok', IMPROVABLE: 'warn', NO_MATCH: 'bad' } as const)[v];
const ORDER: Category[] = ['TOP', 'BOTTOM', 'FOOTWEAR', 'OUTERWEAR', 'ACCESSORY', 'OTHER'];

@Component({
  selector: 'app-advisor',
  imports: [Photo],
  styles: `
    .cols { display: grid; grid-template-columns: 1fr; gap: 16px; align-items: start; }
    @media (min-width: 900px) { .cols { grid-template-columns: 1fr 1fr; } }
    .card { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 14px; margin-bottom: 16px; }
    .card h3 { margin: 0 0 10px; font-size: 15px; }
    .item { display: grid; grid-template-columns: 56px minmax(0, 1fr) auto; gap: 10px; align-items: center; padding: 6px 0; border-bottom: 1px solid var(--border); }
    .item:last-child { border-bottom: 0; }
    .item small { color: var(--muted); display: block; }
    .score { font-size: 54px; font-weight: 700; line-height: 1; }
    .verdict { font-size: 18px; font-weight: 600; }
    .ok { color: var(--ok); } .warn { color: var(--warn); } .bad { color: var(--danger); }
    ul.reasons { list-style: none; margin: 12px 0 0; padding: 0; }
    ul.reasons li { display: grid; grid-template-columns: 22px 1fr auto; gap: 6px; padding: 4px 0; }
    .delta { font-variant-numeric: tabular-nums; color: var(--muted); font-size: 13px; }
    .cat { margin: 10px 0 4px; font-weight: 600; font-size: 14px; }
    .pill { padding: 1px 9px; border-radius: 99px; border: 1px solid currentColor; font-size: 12px; white-space: nowrap; }
    .hint { color: var(--muted); font-size: 13px; }
    select { max-width: 100%; }
  `,
  template: `
    <h2>Asesor de combinaciones</h2>
    <p class="muted">
      Elige entre 2 y {{ max }} prendas para ver si pegan, o empieza con una sola y mira qué le va bien.
      El análisis usa reglas de color, estampados, formalidad y temporada; cada motivo se explica abajo.
    </p>

    <div class="cols">
      <div>
        <div class="card">
          <h3>Tu conjunto ({{ picked().length }}/{{ max }})</h3>
          <div class="row">
            <select #sel aria-label="Añadir prenda" (change)="add(sel.value); sel.value = ''" [disabled]="picked().length >= max">
              <option value="">+ Añadir prenda…</option>
              @for (g of groups(); track g.category) {
                <optgroup [label]="g.label">
                  @for (p of g.items; track p.id) { <option [value]="p.id">{{ describe(p) }}</option> }
                </optgroup>
              }
            </select>
            @if (picked().length) { <button class="btn sm" (click)="clear()">Vaciar</button> }
          </div>
          @for (g of picked(); track g.id) {
            <div class="item">
              <app-photo [file]="g.photoPath" [alt]="title(g)" />
              <div>{{ title(g) }}<small>{{ colorLabel(g) }}{{ g.formalityName ? ' · ' + g.formalityName : '' }} · {{ categoryLabel[g.typeCategory] }}</small></div>
              <button class="btn sm" [attr.aria-label]="'Quitar ' + title(g)" (click)="remove(g.id)">Quitar</button>
            </div>
          } @empty {
            <p class="muted" style="margin-bottom: 0">Aún no hay prendas.</p>
          }
        </div>

        @if (suggestions().length) {
          <div class="card">
            <h3>¿Qué le pega?</h3>
            <p class="hint" style="margin-top: 0">Las mejores opciones de tu armario para completar el conjunto (solo prendas activas y utilizables).</p>
            @for (grp of suggestions(); track grp.category) {
              <div class="cat">{{ categoryLabel[grp.category] }}</div>
              @for (s of grp.items; track s.garment.id) {
                <div class="item">
                  <app-photo [file]="s.garment.photoPath" [alt]="title(s.garment)" />
                  <div>
                    {{ title(s.garment) }} <span class="pill" [class]="'pill ' + toneOf(s.evaluation.verdict)">{{ s.evaluation.score }}</span>
                    <small>{{ colorLabel(s.garment) }} · {{ topReason(s.evaluation.reasons) }}</small>
                  </div>
                  <button class="btn sm" [disabled]="picked().length >= max" (click)="addId(s.garment.id)">Añadir</button>
                </div>
              }
            }
          </div>
        } @else if (picked().length) {
          <p class="muted">No hay más prendas utilizables que sugerir para completar este conjunto.</p>
        }
      </div>

      <div class="card" aria-live="polite">
        <h3>Resultado</h3>
        @if (result(); as r) {
          <div class="score" [class]="'score ' + tone()">{{ r.score }}<small class="muted" style="font-size: 20px"> / 100</small></div>
          <div class="verdict" [class]="'verdict ' + tone()">{{ icon[tone()] }} {{ verdictLabel[r.verdict] }}</div>
          <ul class="reasons">
            @for (x of r.reasons; track $index) {
              <li><span [class]="x.kind" aria-hidden="true">{{ icon[x.kind] }}</span><span>{{ x.text }}</span><span class="delta">{{ delta(x.delta) }}</span></li>
            }
          </ul>
          <p class="hint">Parte de {{ base }} puntos y suma o resta según cada regla. Pega ≥ {{ w.match }}, mejorable ≥ {{ w.improvable }}.</p>
        } @else {
          <p class="muted">Añade al menos 2 prendas para evaluar el conjunto.</p>
        }
      </div>
    </div>
  `,
})
export class AdvisorPage {
  protected readonly store = inject(Store);
  private readonly api = inject(Api);

  /** Prenda con la que empezar (`/asesor?base=ID`, desde la ficha de prenda). */
  readonly baseId = input<string | undefined>(undefined, { alias: 'base' });

  protected readonly max = MAX_ITEMS;
  protected readonly base = WEIGHTS.base;
  protected readonly w = WEIGHTS;
  protected readonly icon = ICON;
  protected readonly categoryLabel = CATEGORY_LABEL;
  protected readonly verdictLabel = VERDICT_LABEL;
  protected readonly title = garmentTitle;
  protected readonly colorLabel = colorLabel;

  /** Prendas activas que pueden formar parte de un conjunto (sin ropa interior). */
  protected readonly pool = signal<GarmentSummary[]>([]);
  protected readonly ids = signal<number[]>([]);

  protected readonly picked = computed(() => this.ids().map((id) => this.pool().find((g) => g.id === id)).filter((g): g is GarmentSummary => !!g));
  private readonly opts = computed(() => ({
    universalSeasonIds: this.store.lookups().seasons.filter((s) => /todo el año/i.test(String(s['name']))).map((s) => s.id as number),
  }));
  protected readonly result = computed(() => (this.picked().length >= 2 ? evaluate(this.picked(), this.opts()) : null));
  protected readonly tone = computed(() => toneOf(this.result()?.verdict ?? 'NO_MATCH'));
  protected readonly suggestions = computed(() => suggest(this.picked(), this.pool(), this.opts()));
  protected readonly groups = computed(() => {
    const taken = new Set(this.ids());
    return ORDER.map((category) => ({
      category,
      label: CATEGORY_LABEL[category],
      items: this.pool().filter((g) => g.typeCategory === category && !taken.has(g.id)),
    })).filter((g) => g.items.length);
  });

  constructor() {
    effect(() => {
      const pool = this.pool();
      const raw = this.baseId();
      if (raw === undefined || this.ids().length || !pool.length) return;
      const id = Number(raw);
      if (pool.some((g) => g.id === id)) this.ids.set([id]);
    });
    void this.load();
  }

  protected readonly toneOf = toneOf;
  protected describe = (g: GarmentSummary) => `${garmentTitle(g)} · ${colorLabel(g)}${g.sizeName ? ' · ' + g.sizeName : ''}`;
  protected delta = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '');
  protected topReason = (reasons: Reason[]) => reasons.find((r) => r.kind === 'bad' || r.kind === 'warn')?.text ?? reasons.find((r) => r.delta > 0)?.text ?? 'Sin problemas detectados.';

  protected add(value: string): void {
    if (value) this.addId(Number(value));
  }

  protected addId(id: number): void {
    if (this.ids().length < MAX_ITEMS && !this.ids().includes(id)) this.ids.update((l) => [...l, id]);
  }

  protected remove(id: number): void {
    this.ids.update((l) => l.filter((x) => x !== id));
  }

  protected clear(): void {
    this.ids.set([]);
  }

  private async load(): Promise<void> {
    try {
      const all = await this.api.bridge.listGarments();
      this.pool.set(all.filter((g) => g.status === 'ACTIVE' && g.typeCategory !== 'UNDERWEAR'));
    } catch (e) {
      this.store.notify(errorMessage(e), true);
    }
  }
}
