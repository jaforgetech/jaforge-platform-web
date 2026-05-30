import { Routes } from '@angular/router';
import { superAdminGuard } from '../../core/services/superadmin.guard';

export const SUPERADMIN_ROUTES: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./login/superadmin-login.component').then(m => m.SuperAdminLoginComponent)
  },
  {
    path: 'dashboard',
    canActivate: [superAdminGuard],
    loadComponent: () => import('./dashboard/superadmin-dashboard.component').then(m => m.SuperAdminDashboardComponent)
  },
  {
    path: 'empresas/:id',
    canActivate: [superAdminGuard],
    loadComponent: () => import('./empresa-detalle/superadmin-empresa-detalle.component').then(m => m.SuperAdminEmpresaDetalleComponent)
  }
];