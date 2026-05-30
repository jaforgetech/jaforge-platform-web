import { Routes } from '@angular/router';
import { guestGuard } from '../../core/guards/guest.guard';

export const AUTH_ROUTES: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./login/login.component').then(m => m.LoginComponent)
  },
  {
    path: 'login-cajero',
    canActivate: [guestGuard],
    loadComponent: () => import('./login-cajero/login-cajero.component').then(m => m.LoginCajeroComponent)
  },
  {
    path: 'select-tenant',
    loadComponent: () => import('./select-tenant/select-tenant.component').then(m => m.SelectTenantComponent)
  },
  {
    path: 'register',
    canActivate: [guestGuard],   // ← solo si NO está logueado
    loadComponent: () => import('./register/register.component').then(m => m.RegisterComponent)
  },
  { path: '', redirectTo: 'login', pathMatch: 'full' }
];