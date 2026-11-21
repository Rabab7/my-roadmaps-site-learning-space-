import type { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./features/workspace/workspace.component').then((m) => m.WorkspaceComponent),
  },
  {
    path: 'supabase',
    loadComponent: () =>
      import('./features/supabase-page/supabase-page.component').then(
        (m) => m.SupabasePageComponent,
      ),
  },
  {
    path: 'cloud',
    redirectTo: 'supabase',
    pathMatch: 'full',
  },
  {
    path: '**',
    redirectTo: '',
  },
];
