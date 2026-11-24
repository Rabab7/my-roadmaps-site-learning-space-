import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { SupabaseService } from '../services/supabase.service';

export const adminGuard: CanActivateFn = async () => {
  const supabase = inject(SupabaseService);
  const router = inject(Router);

  await supabase.initialize();

  if (!supabase.user()) {
    return router.createUrlTree(['/admin/login']);
  }

  const isAdmin = await supabase.verifyAdminSession(true);
  if (isAdmin) {
    return true;
  }

  const status = supabase.adminAuthStatus();
  if (status === 401) {
    return router.createUrlTree(['/admin/login']);
  }
  if (status === 403) {
    return router.createUrlTree(['/unauthorized']);
  }

  // Temporary server/config/network error (503, 500, or unreachable) — never falsely blame permissions or sign out
  return router.createUrlTree(['/admin/login'], {
    queryParams: { reason: 'unavailable' },
  });
};
