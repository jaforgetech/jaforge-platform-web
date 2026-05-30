import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SuperAdminService } from '../services/superadmin.service';

export const superAdminGuard: CanActivateFn = () => {
  const service = inject(SuperAdminService);
  const router  = inject(Router);
  console.log('superAdminGuard - isAuthenticated:', service.isAuthenticated());
  console.log('token:', localStorage.getItem('vendeapp_superadmin_token'));
  if (service.isAuthenticated()) return true;
  return router.createUrlTree(['/superadmin/login']);
};