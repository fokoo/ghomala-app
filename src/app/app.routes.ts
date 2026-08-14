import { Routes } from '@angular/router';
import { authGuard, editorGuard, adminGuard } from './shared/guards/auth.guard';

export const routes: Routes = [
  {
    path: 'auth',
    children: [
      {
        path: 'login',
        loadComponent: () => import('./auth/login/login.component').then(m => m.LoginComponent),
      },
      {
        path: 'register',
        loadComponent: () => import('./auth/register/register.component').then(m => m.RegisterComponent),
      },
    ],
  },
  {
    path: '',
    loadComponent: () => import('./layout/layout.component').then(m => m.LayoutComponent),
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },

      // Dashboard
      { path: 'dashboard',
        loadComponent: () => import('./dashboard/dashboard.component').then(m => m.DashboardComponent) },

      // Dictionary
      { path: 'words',
        loadComponent: () => import('./dictionary/word-list/word-list.component').then(m => m.WordListComponent) },
      { path: 'words/new',
        loadComponent: () => import('./dictionary/word-form/word-form.component').then(m => m.WordFormComponent),
        canActivate: [editorGuard] },
      { path: 'words/next-audio',
        loadComponent: () => import('./dictionary/word-form/word-form.component').then(m => m.WordFormComponent),
        canActivate: [editorGuard],
        data: { nextAudio: true } },
      { path: 'words/:id',
        loadComponent: () => import('./dictionary/word-detail/word-detail.component').then(m => m.WordDetailComponent) },
      { path: 'words/:id/edit',
        loadComponent: () => import('./dictionary/word-form/word-form.component').then(m => m.WordFormComponent),
        canActivate: [editorGuard] },

      // Import / Export
      { path: 'import-export',
        loadComponent: () => import('./dictionary/import-export/import-export.component').then(m => m.ImportExportComponent),
        canActivate: [editorGuard] },

      // Lessons
      { path: 'lessons',
        loadComponent: () => import('./lessons/lesson-list/lesson-list.component').then(m => m.LessonListComponent) },
      { path: 'lessons/new',
        loadComponent: () => import('./lessons/lesson-form/lesson-form.component').then(m => m.LessonFormComponent),
        canActivate: [editorGuard] },
      { path: 'lessons/:id/edit',
        loadComponent: () => import('./lessons/lesson-form/lesson-form.component').then(m => m.LessonFormComponent),
        canActivate: [editorGuard] },

      // Literature
      { path: 'literature',
        loadComponent: () => import('./literature/literature-list/literature-list.component').then(m => m.LiteratureListComponent) },
      { path: 'literature/new',
        loadComponent: () => import('./literature/literature-form/literature-form.component').then(m => m.LiteratureFormComponent),
        canActivate: [editorGuard] },
      { path: 'literature/:id/edit',
        loadComponent: () => import('./literature/literature-form/literature-form.component').then(m => m.LiteratureFormComponent),
        canActivate: [editorGuard] },

      // Profile
      { path: 'profile',
        loadComponent: () => import('./profile/profile.component').then(m => m.ProfileComponent) },

      // Admin
      { path: 'admin',
        loadComponent: () => import('./admin/admin.component').then(m => m.AdminComponent),
        canActivate: [adminGuard] },
    ],
  },
  { path: '**', redirectTo: '' },
];
