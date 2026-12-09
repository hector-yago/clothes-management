import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, GarmentSummary, errorMessage } from '../api';
import { colorLabel, garmentTitle, pendingReview } from '../garment-utils';
import { Photo } from '../photo';
import { Store } from '../store';

@Component({
  selector: 'app-pending',
  imports: [RouterLink, Photo],
  styles: `
    .grid { display: grid; gap: 10px; padding-bottom: 16px; }
    .card { display: flex; gap: 12px; align-items: center; text-decoration: none; color: inherit; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 10px; min-height: 44px; }
    .card app-photo { width: 84px; flex: none; }
    .info { min-width: 0; flex: 1; }
    .card b { display: block; }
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
  protected title = garmentTitle;
  protected color = colorLabel;
  protected last = (g: GarmentSummary) => (g.lastReviewOn ? `Última revisión ${g.lastReviewOn.split('-').reverse().join('/')}` : 'Sin revisiones');

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      this.all.set(await this.api.bridge.listGarments());
    } catch (e) {
      this.store.notify(errorMessage(e), true);
    }
  }
}
