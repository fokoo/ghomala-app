import { inject } from '@angular/core';
import { CanActivateFn, Router, ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';

function waitUntilReady(auth: AuthService): Promise<void> {
  return new Promise(resolve => {
    if (auth.ready()) { resolve(); return; }
    const id = setInterval(() => {
      if (auth.ready()) { clearInterval(id); resolve(); }
    }, 50);
  });
}

export const authGuard: CanActivateFn = async (
  _route: ActivatedRouteSnapshot,
  state: RouterStateSnapshot,
) => {
  const auth   = inject(AuthService);
  const router = inject(Router);
  await waitUntilReady(auth);
  if (auth.currentUser()) return true;
  return router.createUrlTree(['/auth/login'], { queryParams: { returnUrl: state.url } });
};

export const editorGuard: CanActivateFn = async () => {
  const auth   = inject(AuthService);
  const router = inject(Router);
  const toast  = inject(ToastService);
  await waitUntilReady(auth);
  if (auth.isEditor()) return true;
  // Tell the user exactly why they're being redirected
  toast.error(
    `Access denied — your role is "${auth.currentUser()?.role ?? 'unknown'}". ` +
    `Editor or Admin required. Go to /profile → Reload permissions after your role is updated in the DB.`
  );
  return router.createUrlTree(['/dashboard']);
};

export const adminGuard: CanActivateFn = async () => {
  const auth   = inject(AuthService);
  const router = inject(Router);
  const toast  = inject(ToastService);
  await waitUntilReady(auth);
  if (auth.isAdmin()) return true;
  toast.error(
    `Access denied — your role is "${auth.currentUser()?.role ?? 'unknown'}". Admin required.`
  );
  return router.createUrlTree(['/dashboard']);
};
