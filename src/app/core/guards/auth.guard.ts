import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = () => {
  const router = inject(Router);
  const auth = inject(AuthService);
  const token = auth.getToken();

  if (!token) {
    return router.createUrlTree(['/auth/login']);
  }

  const user = auth.currentUser();
  if (!user) {
    auth.logout();
    return false;
  }

  return user.tenantId ? true : router.createUrlTree(['/auth/select-tenant']);
};
