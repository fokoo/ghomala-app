
import { Injectable, signal, NgZone } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Profile } from '../models';

const IDLE_MS    = 10 * 60 * 1000;
const IDLE_EVTS  = ['mousemove','keydown','mousedown','touchstart','scroll','click'];

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly currentUser = signal<Profile | null>(null);
  readonly ready       = signal(false);

  private idleTimer:      ReturnType<typeof setTimeout> | null = null;
  private idleInterval:   ReturnType<typeof setInterval> | null = null;
  private lastActivity    = Date.now();
  private boundResetIdle  = () => this.resetIdleTimer();
  private profileLoading  = false; // guard against concurrent loadProfile calls

  constructor(private supa: SupabaseService, private zone: NgZone) {
    this.init();

    // Re-fetch profile whenever the tab becomes visible — picks up role changes
    // made in the Supabase dashboard without requiring a sign-out.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.currentUser()) {
        this.refreshProfile();
      }
    });
  }

  // ── Init ─────────────────────────────────────────────────────

  private async init(): Promise<void> {
    try {
      const { data: { session } } = await this.zone.runOutsideAngular(() =>
        this.supa.auth.getSession()
      );
      if (session?.user) {
        await this.loadProfile(session.user.id);
        this.startIdleTimer();
      }
    } catch (e) {
      console.warn('[auth] getSession error:', e);
    } finally {
      this.ready.set(true);
    }

    this.supa.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session?.user) {
        await this.loadProfile(session.user.id);
        this.startIdleTimer();
      } else if (event === 'SIGNED_OUT' || (event === 'TOKEN_REFRESHED' && !session)) {
        this.currentUser.set(null);
        this.stopIdleTimer();
      } else if (event === 'TOKEN_REFRESHED' && session?.user) {
        await this.loadProfile(session.user.id);
      }
    });
  }

  // ── Profile ──────────────────────────────────────────────────

  /** Public: force-reload the profile from DB. Call after a role change. */
  async refreshProfile(): Promise<void> {
    const uid = this.currentUser()?.id;
    if (!uid || this.profileLoading) return;
    await this.loadProfile(uid);
  }

  private async loadProfile(userId: string): Promise<void> {
    this.profileLoading = true;
    try {
      // Use maybeSingle() — returns null instead of error when row not found.
      // This avoids masking real errors with PGRST116 noise.
      const { data, error } = await this.zone.runOutsideAngular(() =>
        this.supa.client
          .from('profiles')
          .select('id, email, role, full_name, created_at')
          .eq('id', userId)
          .maybeSingle()
      );

      if (error) {
        console.warn('[auth] loadProfile error:', error.code, error.message);
        // Only set a minimal fallback if we have NO user at all yet.
        // Never downgrade an already-loaded user on a transient error.
        if (!this.currentUser()) {
          this.currentUser.set({ id: userId, email: '', role: 'viewer' });
        }
        return;
      }

      if (data) {
        console.log('[auth] role from DB:', (data as Profile).role);
        // Always write the fresh DB value — this is how role changes propagate
        this.currentUser.set(data as Profile);
      } else {
        // Row doesn't exist yet (trigger may not have fired).
        // Wait briefly and retry once before giving up.
        await new Promise(r => setTimeout(r, 600));
        const { data: retry } = await this.zone.runOutsideAngular(() =>
          this.supa.client
            .from('profiles')
            .select('id, email, role, full_name, created_at')
            .eq('id', userId)
            .maybeSingle()
        );

        if (retry) {
          this.currentUser.set(retry as Profile);
        } else if (!this.currentUser()) {
          this.currentUser.set({ id: userId, email: '', role: 'viewer' });
        }
      }
    } catch (err) {
      console.warn('[auth] loadProfile threw:', err);
      if (!this.currentUser()) {
        this.currentUser.set({ id: userId, email: '', role: 'viewer' });
      }
    } finally {
      this.profileLoading = false;
    }
  }

  // ── Idle timer ───────────────────────────────────────────────

  private startIdleTimer(): void {
    this.stopIdleTimer();
    this.lastActivity = Date.now();

    // Record activity time on each user event — simple and Zone.js-safe
    this.zone.runOutsideAngular(() => {
      IDLE_EVTS.forEach(e =>
        window.addEventListener(e, this.boundResetIdle, { passive: true })
      );

      // Check every 30 seconds whether the user has been idle for IDLE_MS
      // This is simpler and more reliable than resetting a setTimeout on each event
      this.idleInterval = setInterval(() => {
        if (Date.now() - this.lastActivity >= IDLE_MS) {
          this.zone.run(() => this.idleSignOut());
        }
      }, 30_000);
    });
  }

  private stopIdleTimer(): void {
    if (this.idleTimer)    { clearTimeout(this.idleTimer);      this.idleTimer    = null; }
    if (this.idleInterval) { clearInterval(this.idleInterval);  this.idleInterval = null; }
    IDLE_EVTS.forEach(e => window.removeEventListener(e, this.boundResetIdle));
  }

  // boundResetIdle now just updates the timestamp — no setTimeout manipulation
  private resetIdleTimer(): void {
    this.lastActivity = Date.now();
  }

  private async idleSignOut(): Promise<void> {
    await this.signOut();
    window.location.href = '/auth/login?reason=idle';
  }

  // ── Public API ───────────────────────────────────────────────

  async signIn(email: string, password: string) {
    const { data, error } = await this.zone.runOutsideAngular(() =>
      this.supa.auth.signInWithPassword({ email, password })
    );
    if (error) throw error;
    if (data.user) await this.loadProfile(data.user.id);
    return data;
  }

  async signUp(email: string, password: string, fullName: string) {
    const { data, error } = await this.zone.runOutsideAngular(() =>
      this.supa.auth.signUp({ email, password, options: { data: { full_name: fullName } } })
    );
    if (error) throw error;
    return data;
  }

  async signOut(): Promise<void> {
    this.stopIdleTimer();
    this.currentUser.set(null);
    try { await this.zone.runOutsideAngular(() => this.supa.auth.signOut()); } catch { /* ignore */ }
  }

  isAdmin():  boolean { return this.currentUser()?.role === 'admin'; }
  isEditor(): boolean {
    const r = this.currentUser()?.role;
    return r === 'admin' || r === 'editor';
  }

  async updateUserRole(userId: string, role: string): Promise<void> {
    const { error } = await this.zone.runOutsideAngular(() =>
      this.supa.client.from('profiles').update({ role }).eq('id', userId)
    );
    if (error) throw error;
  }

  async updateProfile(updates: Partial<Pick<Profile, 'full_name'>>): Promise<void> {
    const uid = this.currentUser()?.id;
    if (!uid) return;
    const { error } = await this.zone.runOutsideAngular(() =>
      this.supa.client.from('profiles').update(updates).eq('id', uid)
    );
    if (error) throw error;
    this.currentUser.update(p => p ? { ...p, ...updates } : p);
  }
}
