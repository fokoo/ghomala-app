import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../../environments/environment';

// Disable navigator.locks before Supabase client init to prevent Zone.js hang
if (typeof navigator !== 'undefined' && navigator.locks) {
  try {
    Object.defineProperty(navigator, 'locks', { value: undefined, writable: true, configurable: true });
  } catch { (navigator as any).locks = undefined; }
}

/**
 * SupabaseService — provides the Supabase client for DATABASE access only.
 * Auth is handled by Firebase Auth (auth.service.ts).
 * Storage is handled by Cloudflare R2 (cloudflare-audio.adapter.ts).
 *
 * RLS note: since we no longer use Supabase Auth, RLS policies using
 * auth.uid() won't match. For the words table, disable RLS or use
 * service-role key. Use the anon key for reads only.
 */
@Injectable({ providedIn: 'root' })
export class SupabaseService {
  readonly client: SupabaseClient;

  constructor() {
    this.client = createClient(environment.supabaseUrl, environment.supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: {
        // No auth header — requests go through as anon
      },
    });
  }

  get storage() { return this.client.storage; }
}
