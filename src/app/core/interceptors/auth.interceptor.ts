import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const authService = inject(AuthService);
  const isSuperAdmin = req.url.includes('/api/superadmin');
  const isAuthEndpoint = req.url.includes('/api/auth/');

  const handleError = (err: any) => {
    if (err?.status === 401) {
      // Auth endpoints devuelven 401 por credenciales incorrectas — el componente lo maneja
      if (!isAuthEndpoint) {
        if (isSuperAdmin) {
          localStorage.removeItem('vendeapp_superadmin_token');
          router.navigate(['/superadmin/login']);
        } else {
          authService.logout();
        }
      }
    } else if (err?.status === 403 && err?.error?.code === 'TENANT_SUSPENDED') {
      localStorage.removeItem('vendeapp_token');
      localStorage.removeItem('vendeapp_user');
      localStorage.removeItem('vendeapp_session');
      localStorage.setItem(
        'vendeapp_auth_notice',
        err?.error?.message ?? err?.error?.error ?? 'Esta empresa se encuentra suspendida.'
      );
      router.navigate(['/auth/login'], { queryParams: { reason: 'suspended' } });
    } else if (err?.status === 403 && err?.error?.code === 'TENANT_REQUIRED') {
      const user = authService.currentUser();
      if (user?.tenants?.length) {
        router.navigate(['/auth/select-tenant']);
      } else {
        authService.logout();
      }
    }

    return throwError(() => err);
  };

  try {
    let token: string | null = null;

    if (isSuperAdmin) {
      token = localStorage.getItem('vendeapp_superadmin_token');
    } else {
      token = localStorage.getItem('vendeapp_token');
      if (!token) {
        const saved = localStorage.getItem('vendeapp_session');
        if (saved) {
          const session = JSON.parse(saved);
          token = session?.token ?? null;
        }
      }
    }

    if (token) {
      return next(req.clone({
        setHeaders: { Authorization: `Bearer ${token}` }
      })).pipe(catchError(handleError));
    }
  } catch {}

  return next(req).pipe(catchError(handleError));
};
