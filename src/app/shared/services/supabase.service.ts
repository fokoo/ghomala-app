import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  readonly client: SupabaseClient;

  constructor() {
    if (!environment.supabaseUrl || environment.supabaseUrl.includes('YOUR_SUPABASE')) {
      console.error(
        '[SupabaseService] supabaseUrl is not configured in environment.ts — ' +
        'every database call will hang or fail. Set environment.supabaseUrl.'
      );
    }
    if (!environment.supabaseKey || environment.supabaseKey.includes('YOUR_SUPABASE')) {
      console.error(
        '[SupabaseService] supabaseKey is not configured in environment.ts — ' +
        'every database call will hang or fail. Set environment.supabaseKey.'
      );
    }

    this.client = createClient(environment.supabaseUrl, environment.supabaseKey, {
      auth: {
        storage: window.localStorage,
        storageKey: 'ghomala-auth',
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        // No-op lock as a second layer of defense — used for any codepath
        // that still calls the injected `lock` function instead of
        // navigator.locks.request directly.
        lock: <R>(_n: string, _t: number, fn: () => Promise<R>): Promise<R> => fn(),
      },
    });
  }

  get auth()    { return this.client.auth; }
  get storage() { return this.client.storage; }
}
