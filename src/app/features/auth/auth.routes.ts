import { Routes } from '@angular/router';

export const AUTH_ROUTES: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./login/login.component').then(m => m.LoginComponent)
  },
  {
    path: 'login-cajero',
    loadComponent: () => import('./login-cajero/login-cajero.component').then(m => m.LoginCajeroComponent)
  },
  {
    path: 'select-tenant',
    loadComponent: () => import('./select-tenant/select-tenant.component').then(m => m.SelectTenantComponent)
  },
  { path: '', redirectTo: 'login', pathMatch: 'full' }
];
