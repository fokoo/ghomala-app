import { Injectable, signal } from '@angular/core';
import {
  getAuth, Auth, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut as fbSignOut, onAuthStateChanged, User, updatePassword,
} from 'firebase/auth';
import {
  getFirestore, Firestore, doc, getDoc, setDoc, onSnapshot,
} from 'firebase/firestore';
import { getApps, initializeApp } from 'firebase/app';
import { environment } from '../../../environments/environment';
import { Profile } from '../models';

const IDLE_MS   = 10 * 60 * 1000;
const IDLE_EVTS = ['mousemove','keydown','mousedown','touchstart','scroll','click'];

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly currentUser = signal<Profile | null>(null);
  readonly ready       = signal(false);

  private readonly auth:  Auth;
  private readonly db:    Firestore;

  private idleTimer:      ReturnType<typeof setTimeout> | null = null;
  private idleInterval:   ReturnType<typeof setInterval> | null = null;
  private lastActivity    = Date.now();
  private boundResetIdle  = () => { this.lastActivity = Date.now(); };
  private profileUnsub:   (() => void) | null = null;

  constructor() {
    const app   = getApps().length ? getApps()[0] : initializeApp(environment.firebase);
    this.auth   = getAuth(app);
    this.db     = getFirestore(app);

    // Firebase Auth state observer
    onAuthStateChanged(this.auth, async (user) => {
      if (user) {
        await this.loadProfile(user);
        this.startIdleTimer();
      } else {
        this.currentUser.set(null);
        this.stopIdleTimer();
        this.profileUnsub?.();
      }
      this.ready.set(true);
    });

    // Re-check when tab becomes visible.
    // Also reset the idle timer's activity timestamp here — browsers
    // throttle setInterval in background tabs, so returning to a
    // long-backgrounded tab must not be treated as "idle" activity gap.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.lastActivity = Date.now();
        if (this.auth.currentUser) this.loadProfile(this.auth.currentUser);
      }
    });
  }

  // ── Profile ──────────────────────────────────────────────────

  private async loadProfile(user: User): Promise<void> {
    // Live listener on ghomala_users/{uid} — role changes propagate instantly
    this.profileUnsub?.();
    this.profileUnsub = onSnapshot(
      doc(this.db, 'ghomala_users', user.uid),
      (snap) => {
        const role = snap.data()?.['role'] ?? 'viewer';
        console.log('[auth] role from Firestore:', role);
        this.currentUser.set({
            id:        user.uid,
            email:     user.email ?? '',
            role:      role as Profile['role'],
            full_name: user.displayName ?? undefined,
          });
      },
      (err) => console.warn('[auth] profile listener error:', err.message)
    );
  }

  async refreshProfile(): Promise<void> {
    if (this.auth.currentUser) await this.loadProfile(this.auth.currentUser);
  }

  // ── Idle timer ───────────────────────────────────────────────

  private startIdleTimer(): void {
    this.stopIdleTimer();
    this.lastActivity = Date.now();
    IDLE_EVTS.forEach(e =>
      window.addEventListener(e, this.boundResetIdle, { passive: true })
    );
    this.idleInterval = setInterval(() => {
      // Skip the check entirely while the tab is hidden/backgrounded —
      // browsers throttle timers there, so a stale check right as the
      // tab regains focus could otherwise fire a false idle sign-out.
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - this.lastActivity >= IDLE_MS) {
        this.idleSignOut();
      }
    }, 30_000);
  }

  private stopIdleTimer(): void {
    if (this.idleInterval) { clearInterval(this.idleInterval); this.idleInterval = null; }
    IDLE_EVTS.forEach(e => window.removeEventListener(e, this.boundResetIdle));
  }

  private async idleSignOut(): Promise<void> {
    console.log('[auth] idle timeout reached — signing out. Idle for',
      Math.round((Date.now() - this.lastActivity) / 1000), 'seconds');
    await this.signOut();
    window.location.href = '/auth/login?reason=idle';
  }

  // ── Public API ───────────────────────────────────────────────

  async signIn(email: string, password: string): Promise<void> {
    await signInWithEmailAndPassword(this.auth, email, password);
  }

  async signUp(email: string, password: string, fullName: string): Promise<void> {
    const { user } = await createUserWithEmailAndPassword(this.auth, email, password);
    // Create profile doc in Firestore
    await setDoc(doc(this.db, 'ghomala_users', user.uid), {
      email,
      full_name: fullName,
      role: 'viewer',
      created_at: new Date().toISOString(),
    });
  }

  async signOut(): Promise<void> {
    this.stopIdleTimer();
    this.profileUnsub?.();
    this.currentUser.set(null);
    try { await fbSignOut(this.auth); } catch {}
  }

  async updatePassword(newPassword: string): Promise<void> {
    if (!this.auth.currentUser) throw new Error('Not signed in');
    await updatePassword(this.auth.currentUser!, newPassword);
  }

  /** Get Firebase ID token — used by Cloudflare Worker for audio uploads. */
  async getIdToken(): Promise<string | null> {
    try {
      if (!this.auth.currentUser) return null;
      return await this.auth.currentUser!.getIdToken(false);
    } catch { return null; }
  }

  isAdmin():  boolean { return this.currentUser()?.role === 'admin'; }
  isEditor(): boolean {
    const r = this.currentUser()?.role;
    return r === 'admin' || r === 'editor';
  }

  /** Update own profile (full_name) in Firestore. */
  async updateProfile(updates: { full_name?: string }): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    if (!uid) return;
    await setDoc(doc(this.db, 'ghomala_users', uid), updates, { merge: true });
    this.currentUser.update(p => p ? { ...p, ...updates } : p);
  }

  /** Update another user's role (admin only) — writes to ghomala_users/{uid}. */
  async updateUserRole(userId: string, role: string): Promise<void> {
    await setDoc(doc(this.db, 'ghomala_users', userId), { role }, { merge: true });
  }
}
