import { HttpInterceptorFn } from '@angular/common/http';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  try {
    const saved = localStorage.getItem('vendeapp_session');
    if (saved) {
      const session = JSON.parse(saved);
      const token = session?.token;
      if (token) {
        const authReq = req.clone({
          setHeaders: { Authorization: `Bearer ${token}` }
        });
        return next(authReq);
      }
    }
  } catch {}
  return next(req);
};