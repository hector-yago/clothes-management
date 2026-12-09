import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Store } from '../store';

@Component({
  selector: 'app-more',
  imports: [RouterLink],
  styles: `
    ul { list-style: none; margin: 0 0 16px; padding: 0; display: grid; gap: 8px; }
    a { display: flex; align-items: center; min-height: 48px; padding: 0 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); color: var(--text); text-decoration: none; }
  `,
  template: `
    <h2>Más</h2>
    <ul>
      <li><a routerLink="/administracion">Administración de desplegables</a></li>
      <li><a routerLink="/ajustes">Ajustes y copias</a></li>
    </ul>
    <p class="muted">Versión {{ store.about()?.appVersion }}</p>
  `,
})
export class MorePage {
  protected readonly store = inject(Store);
}
