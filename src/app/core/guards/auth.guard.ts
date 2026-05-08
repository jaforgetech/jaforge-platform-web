import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  // Verificar signal primero
  if (auth.isAuthenticated()) return true;

  // Fallback: verificar localStorage directamente
  try {
    const saved = localStorage.getItem('vendeapp_session');
    if (saved) {
      const session = JSON.parse(saved);
      if (session?.token) return true;
    }
  } catch {}

  return router.createUrlTree(['/auth/login']);
};