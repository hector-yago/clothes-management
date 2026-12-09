import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Store } from './store';
import { AppUpdate } from './update';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected readonly store = inject(Store);
  protected readonly update = inject(AppUpdate);
  protected readonly tabs = [
    { path: '/armario', label: 'Armario', icon: '👕' },
    { path: '/objetivos', label: 'Objetivos', icon: '🎯' },
    { path: '/asesor', label: 'Asesor', icon: '✨' },
    { path: '/estadisticas', label: 'Estadísticas', icon: '📊' },
    { path: '/mas', label: 'Más', icon: '⋯' },
  ];
}
