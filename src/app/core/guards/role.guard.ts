import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const allowRoles = (roles: string[]): CanActivateFn => {
  return () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    const rol = auth.currentUser()?.rol ?? '';

    if (roles.includes(rol)) return true;
    return router.createUrlTree([rol === 'cajero' ? '/caja' : '/dashboard']);
  };
};
