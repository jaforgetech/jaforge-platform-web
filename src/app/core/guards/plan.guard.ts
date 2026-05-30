import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { PlanService } from '../services/plan.service';

export const requireMultisucursal: CanActivateFn = async () => {
  const planService = inject(PlanService);
  const router = inject(Router);

  try {
    const limites = planService.limites() ?? await planService.getLimites();
    if (limites.sucursalesHabilitadas) return true;
  } catch {
    return router.createUrlTree(['/dashboard']);
  }

  return router.createUrlTree(['/configuracion']);
};
