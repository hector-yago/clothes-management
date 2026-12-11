import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, GarmentSummary, TargetRow, errorMessage } from '../api';
import { actionTag, colorLabel, garmentTitle, pastLifespan, pendingReview } from '../garment-utils';
import { Photo } from '../photo';
import { Store } from '../store';
import { neededIds } from '../targets-utils';

@Component({
  selector: 'app-pending',
  imports: [RouterLink, Photo],
  styles: `
    .grid { display: grid; gap: 10px; padding-bottom: 16px; }
    .card { display: flex; gap: 12px; align-items: center; text-decoration: none; color: inherit; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 10px; min-height: 44px; }
    .card app-photo { width: 84px; flex: none; }
    .info { min-width: 0; flex: 1; }
    .card b { display: block; }
    .tag { font-size: 12px; font-weight: 600; border-radius: 10px; padding: 1px 8px; border: 1px solid var(--border); margin-right: 4px; }
    .tag.need { color: var(--ok, #1a7f37); border-color: currentColor; }
    .tag.spare { color: var(--danger); border-color: currentColor; }
    .tag.vida { color: var(--warn); border-color: currentColor; }
    .tag.tirar { color: var(--danger); background: color-mix(in srgb, var(--danger) 14%, var(--surface)); }
    .tag.donar { color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, var(--surface)); }
    .tag.sustituir { color: var(--warn); background: color-mix(in srgb, var(--warn) 14%, var(--surface)); }
    .tags { margin-top: 4px; }
    .meta { margin-top: 4px; font-size: 13px; color: var(--muted); }
    .back { display: inline-flex; align-items: center; min-height: 44px; margin-right: 8px; }
    @media (hover: hover) { .card:hover { border-color: var(--accent); } }
  `,
  template: `
    <p><a class="back" routerLink="/armario">← Mi armario</a><b>Pendientes de revisar</b></p>
    <p class="muted">Prendas activas sin revisión en el último año ({{ list().length }}).</p>
    <div class="grid">
      @for (g of list(); track g.id) {
        <a class="card" [routerLink]="['/armario', g.id]">
          <app-photo [file]="g.photoPath" [alt]="title(g)" />
          <div class="info">
            <b>{{ title(g) }}</b>
            <div class="meta">{{ color(g) }}@if (g.sizeName) { · {{ g.sizeName }} }</div>
            <div class="meta">{{ last(g) }}</div>
            <div class="tags">
              @if (rated(g)) { @if (needed().needed.has(g.id)) { <span class="tag need">Necesaria</span> } @else { <span class="tag spare">No necesaria</span> } }
              @if (pastLife(g)) { <span class="tag vida" title="Supera la vida útil habitual de este tipo de prenda">Fin de vida</span> }
              @if (action(g); as a) { <span class="tag" [class.tirar]="a === 'Tirar'" [class.donar]="a === 'Donar'" [class.sustituir]="a === 'Sustituir'">{{ a }}</span> }
            </div>
          </div>
        </a>
      } @empty {
        <p class="muted">No hay prendas pendientes de revisar.</p>
      }
    </div>
  `,
})
export class PendingPage {
  private readonly store = inject(Store);
  private readonly api = inject(Api);
  private readonly all = signal<GarmentSummary[]>([]);

  /** Las más antiguas primero. */
  protected readonly list = computed(() =>
    this.all()
      .filter((g) => pendingReview(g))
      .sort((a, b) => (a.lastReviewOn ?? '').localeCompare(b.lastReviewOn ?? '')),
  );
  private readonly targets = signal<TargetRow[]>([]);
  private readonly needed = computed(() => neededIds(this.targets(), this.all()));
  protected rated = (g: GarmentSummary) => this.needed().types.has(g.typeId) && g.conditionUsable;
  protected pastLife = (g: GarmentSummary) => pastLifespan(g);
  protected action = (g: GarmentSummary) => actionTag(g, this.needed().types.has(g.typeId) ? this.needed().needed.has(g.id) : null);
  protected title = garmentTitle;
  protected color = colorLabel;
  protected last = (g: GarmentSummary) => (g.lastReviewOn ? `Última revisión ${g.lastReviewOn.split('-').reverse().join('/')}` : 'Sin revisiones');

  constructor() {
    void this.load();
  }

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
