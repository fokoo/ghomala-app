import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  readonly client: SupabaseClient;

  constructor() {
    this.client = createClient(environment.supabaseUrl, environment.supabaseKey, {
      auth: {
        storage: window.localStorage,
        storageKey: 'ghomala-auth',
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        // No-op lock: navigator.locks is intercepted by Zone.js and causes
        // NavigatorLockAcquireTimeoutError. This bypasses it for a single-tab SPA.
        // The generic <R> matches the LockFunc signature in @supabase/auth-js.
        lock: <R>(_n: string, _t: number, fn: () => Promise<R>): Promise<R> => fn(),
      },
    });
  }

  get auth()    { return this.client.auth; }
  get storage() { return this.client.storage; }
}
