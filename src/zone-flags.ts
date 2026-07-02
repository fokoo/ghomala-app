/**
 * Zone.js configuration flags — must be set BEFORE zone.js is imported.
 *
 * Zone.js patches the browser's fetch API which causes Supabase HTTP
 * requests to hang indefinitely when used with Angular's change detection.
 * Disabling fetch patching lets Supabase use the native fetch directly.
 *
 * See: https://github.com/angular/angular/blob/main/packages/zone.js/lib/zone-flags.ts
 */

// Disable fetch patching — Supabase JS uses fetch internally and hangs
// when Zone.js intercepts it alongside navigator.locks
(window as any).__Zone_disable_fetch = true;

// Also disable XHR patching for completeness (Supabase uses fetch not XHR,
// but this prevents other potential network-call hangs)
(window as any).__Zone_disable_XHR = false; // keep XHR — Angular needs it
