import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../../environments/environment';

// Disable navigator.locks before Supabase client init to prevent Zone.js hang
if (typeof navigator !== 'undefined' && navigator.locks) {
  try {
    Object.defineProperty(navigator, 'locks', {
      value: undefined, writable: true, configurable: true,
    });
  } catch { (navigator as any).locks = undefined; }
}

/**
 * SupabaseService — READ-ONLY database access via the anon key.
 *
 * SECURITY: This client must NEVER use the service-role key. The
 * service-role key bypasses all RLS and must only ever live on a
 * server (Supabase Edge Function), never in browser-shipped code.
 *
 * Writes (create/update/delete on `words`) go through the
 * `word-write` Edge Function, which verifies the user's Firebase ID
 * token + role server-side before using the service-role key itself.
 * See: word.service.ts → callSecureWrite()
 */
@Injectable({ providedIn: 'root' })
export class SupabaseService {
  readonly client: SupabaseClient;

  constructor() {
    this.client = createClient(
      environment.supabaseUrl,
      environment.supabaseKey, // anon key ONLY — safe for the browser
      { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
    );
  }

  get storage() { return this.client.storage; }

  /** Base URL for calling Edge Functions, e.g. `${functionsUrl}/word-write` */
  get functionsUrl(): string {
    return `${environment.supabaseUrl}/functions/v1`;
  }
}
