// ── Disable navigator.locks BEFORE Zone.js loads ─────────────────
// @supabase/supabase-js v2 calls navigator.locks.request() internally
// to serialize auth operations. Zone.js patches navigator.locks and
// causes the request to hang indefinitely (no resolve, no reject).
// Removing the API entirely forces Supabase to use its no-op fallback.
// This must run before Angular/Zone.js bootstraps.
if (typeof navigator !== 'undefined' && navigator.locks) {
  try {
    Object.defineProperty(navigator, 'locks', {
      value: undefined,
      writable: true,
      configurable: true,
    });
  } catch {
    (navigator as any).locks = undefined;
  }
}

import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { AppComponent } from './app/app.component';

bootstrapApplication(AppComponent, appConfig)
  .catch((err) => console.error(err));
