import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { SupabaseService } from '../services/supabase.service';

export const guestOnlyGuard: CanActivateFn = async () => {
  const supabase = inject(SupabaseService);
  const router = inject(Router);

  await supabase.initialize();

  if (supabase.user()) {
    return router.createUrlTree(['/dashboard']);
  }

  return true;
};
