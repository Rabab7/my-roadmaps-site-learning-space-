import type { Routes } from '@angular/router';
import { adminGuard } from './core/guards/admin.guard';
import { guestOnlyGuard } from './core/guards/guest-only.guard';
import { studentAuthGuard } from './core/guards/student-auth.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./features/workspace/workspace.component').then((m) => m.WorkspaceComponent),
  },
  {
    path: 'dashboard',
    canActivate: [studentAuthGuard],
    loadComponent: () =>
      import('./features/workspace/workspace.component').then((m) => m.WorkspaceComponent),
  },
  {
    path: 'my-roadmaps',
    canActivate: [studentAuthGuard],
    loadComponent: () =>
      import('./features/my-learning/my-learning.component').then((m) => m.MyLearningComponent),
  },
  {
    path: 'my-learning',
    redirectTo: 'my-roadmaps',
    pathMatch: 'full',
  },
  {
    path: 'profile',
    canActivate: [studentAuthGuard],
    loadComponent: () =>
      import('./features/profile/student-profile.component').then(
        (m) => m.StudentProfileComponent,
      ),
  },
  {
    path: 'login',
    canActivate: [guestOnlyGuard],
    data: { mode: 'login' },
    loadComponent: () =>
      import('./features/auth/student-auth-page.component').then(
        (m) => m.StudentAuthPageComponent,
      ),
  },
  {
    path: 'register',
    canActivate: [guestOnlyGuard],
    data: { mode: 'register' },
    loadComponent: () =>
      import('./features/auth/student-auth-page.component').then(
        (m) => m.StudentAuthPageComponent,
      ),
  },
  {
    path: 'forgot-password',
    data: { mode: 'forgot' },
    loadComponent: () =>
      import('./features/auth/student-auth-page.component').then(
        (m) => m.StudentAuthPageComponent,
      ),
  },
  {
    path: 'reset-password',
    data: { mode: 'reset' },
    loadComponent: () =>
      import('./features/auth/student-auth-page.component').then(
        (m) => m.StudentAuthPageComponent,
      ),
  },
  {
    path: 'admin/login',
    loadComponent: () =>
      import('./features/admin/admin-login.component').then((m) => m.AdminLoginComponent),
  },
  {
    path: 'admin',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./features/admin/admin-dashboard.component').then(
        (m) => m.AdminDashboardComponent,
      ),
  },
  {
    path: 'admin/students/:id',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./features/admin/admin-student-detail.component').then(
        (m) => m.AdminStudentDetailComponent,
      ),
  },
  {
    path: 'unauthorized',
    loadComponent: () =>
      import('./features/auth/unauthorized.component').then((m) => m.UnauthorizedComponent),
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
