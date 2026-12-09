import { Routes } from '@angular/router';
import { AdminPage } from './pages/admin';
import { AdvisorPage } from './pages/advisor';
import { MorePage } from './pages/more';
import { GarmentPage } from './pages/garment';
import { SettingsPage } from './pages/settings';
import { StatsPage } from './pages/stats';
import { TargetsPage } from './pages/targets';
import { WardrobePage } from './pages/wardrobe';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'armario' },
  { path: 'armario', component: WardrobePage },
  { path: 'armario/nueva', component: GarmentPage },
  { path: 'armario/:id', component: GarmentPage },
  { path: 'estadisticas', component: StatsPage },
  { path: 'objetivos', component: TargetsPage },
  { path: 'asesor', component: AdvisorPage },
  { path: 'mas', component: MorePage },
  { path: 'administracion', component: AdminPage },
  { path: 'ajustes', component: SettingsPage },
  { path: '**', redirectTo: 'armario' },
];
