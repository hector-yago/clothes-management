import { Routes } from '@angular/router';
import { GarmentPage } from './pages/garment';
import { SettingsPage } from './pages/settings';
import { StatsPage } from './pages/stats';
import { TargetsPage } from './pages/targets';
import { PendingPage } from './pages/pending';
import { DiscardPage } from './pages/discard';
import { WardrobePage } from './pages/wardrobe';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'armario' },
  { path: 'armario', component: WardrobePage },
  { path: 'armario/pendientes', component: PendingPage },
  { path: 'armario/deshechar', component: DiscardPage },
  { path: 'armario/nueva', component: GarmentPage },
  { path: 'armario/:id', component: GarmentPage },
  { path: 'estadisticas', component: StatsPage },
  { path: 'objetivos', component: TargetsPage },
  { path: 'mas', redirectTo: 'ajustes' },
  { path: 'ajustes', component: SettingsPage },
  { path: '**', redirectTo: 'armario' },
];
