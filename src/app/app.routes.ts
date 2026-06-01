import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { allowRoles } from './core/guards/role.guard';
import { requireMultisucursal } from './core/guards/plan.guard';

export const routes: Routes = [
  // Storefront público — sin auth guard
  {
    path: 'tienda/:slug',
    loadComponent: () => import('./features/storefront/storefront.component').then(m => m.StorefrontComponent)
  },
  {
    path: 'superadmin',
    loadChildren: () => import('./features/superadmin/superadmin.routes').then(m => m.SUPERADMIN_ROUTES)
  },
  {
    path: 'auth',
    loadChildren: () => import('./features/auth/auth.routes').then(m => m.AUTH_ROUTES)
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./shared/layout/shell.component').then(m => m.ShellComponent),
    children: [
      { path: 'dashboard', canActivate: [allowRoles(['owner','admin','supervisor'])], loadComponent: () => import('./features/dashboard/dashboard.component').then(m => m.DashboardComponent) },
      { path: 'caja', canActivate: [allowRoles(['owner','admin','supervisor','cajero'])], loadComponent: () => import('./features/caja/caja.component').then(m => m.CajaComponent) },
      { path: 'productos', canActivate: [allowRoles(['owner','admin','supervisor'])], loadComponent: () => import('./features/productos/productos.component').then(m => m.ProductosComponent) },
      { path: 'inventario', canActivate: [allowRoles(['owner','admin','supervisor'])], loadComponent: () => import('./features/inventario/inventario.component').then(m => m.InventarioComponent) },
      { path: 'traslados', canActivate: [allowRoles(['owner','admin','supervisor']), requireMultisucursal], loadComponent: () => import('./features/traslados/traslados.component').then(m => m.TrasladosComponent) },
      { path: 'proveedores', canActivate: [allowRoles(['owner','admin'])], loadComponent: () => import('./features/proveedores/proveedores.component').then(m => m.ProveedoresComponent) },
      { path: 'ordenes-compra', canActivate: [allowRoles(['owner','admin','supervisor'])], loadComponent: () => import('./features/ordenes/ordenes-compra.component').then(m => m.OrdenesCompraComponent) },
      { path: 'reportes', canActivate: [allowRoles(['owner','admin'])], loadComponent: () => import('./features/reportes/reportes.component').then(m => m.ReportesComponent) },
      { path: 'pedidos-online', canActivate: [allowRoles(['owner','admin'])], loadComponent: () => import('./features/pedidos-online/pedidos-online.component').then(m => m.PedidosOnlineComponent) },
      { path: 'repartidores', canActivate: [allowRoles(['owner','admin'])], loadComponent: () => import('./features/repartidores/repartidores.component').then(m => m.RepartidoresComponent) },
      { path: 'carga-masiva', canActivate: [allowRoles(['owner','admin'])], loadComponent: () => import('./features/setup/setup.component').then(m => m.SetupComponent) },
      { path: 'configuracion', canActivate: [allowRoles(['owner','admin'])], loadComponent: () => import('./features/configuracion/configuracion.component').then(m => m.ConfiguracionComponent) },
    ]
  },
  { path: '**', redirectTo: '/auth/login' }
];
