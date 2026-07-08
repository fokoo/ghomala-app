import { Component, NgZone, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../shared/services/auth.service';
import { ToastService } from '../shared/services/toast.service';
import { Router } from '@angular/router';
import { SupabaseService } from '../shared/services/supabase.service';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page-header">
      <div>
        <h1>My Profile</h1>
        <p class="text-muted text-sm" style="margin-top:0.25rem">Account settings</p>
      </div>
    </div>

    <div class="page-content" style="max-width:560px">

      <div class="card" style="margin-bottom:1.5rem">
        <div class="form-section-title">◈ Account</div>
        <div style="display:flex;align-items:center;gap:1rem;margin-bottom:1.5rem">
          <div class="user-avatar" style="width:56px;height:56px;font-size:1.25rem;flex-shrink:0">
            {{ initials() }}
          </div>
          <div>
            <div style="font-weight:600">{{ auth.currentUser()?.email }}</div>
            <span class="badge"
                  [class]="auth.isAdmin() ? 'badge-warning' : auth.isEditor() ? 'badge-info' : 'badge-muted'"
                  style="margin-top:4px;display:inline-flex">
              {{ auth.currentUser()?.role }}
            </span>
          </div>
        </div>
        <div class="form-group" style="margin-bottom:1rem">
          <label>Full Name</label>
          <input [(ngModel)]="fullName" placeholder="Your full name">
        </div>
        <button class="btn btn-primary" (click)="saveProfile()" [disabled]="saving()">
          @if (saving()) { <span class="loading-spinner"></span> }
          Save Changes
        </button>
      </div>

      <div class="card" style="margin-bottom:1.5rem">
        <div class="form-section-title">◈ Change Password</div>
        <div class="form-group" style="margin-bottom:1rem">
          <label>New Password</label>
          <input type="password" [(ngModel)]="newPassword"
                 placeholder="At least 8 characters" autocomplete="new-password">
        </div>
        <div class="form-group" style="margin-bottom:1rem">
          <label>Confirm New Password</label>
          <input type="password" [(ngModel)]="confirmPassword"
                 placeholder="Repeat new password" autocomplete="new-password">
        </div>
        @if (passwordError()) {
          <div class="alert alert-error" style="margin-bottom:1rem">{{ passwordError() }}</div>
        }
        <button class="btn btn-secondary" (click)="changePassword()" [disabled]="changingPw()">
          @if (changingPw()) { <span class="loading-spinner"></span> }
          Update Password
        </button>
      </div>

      <div class="card" style="border-color:rgba(192,57,43,0.3)">
        <div class="form-section-title" style="color:var(--danger)">◈ Session</div>

        <!-- Refresh role: useful after an admin changes your role in the DB -->
        <div style="margin-bottom:1.25rem;padding-bottom:1.25rem;border-bottom:1px solid var(--border)">
          <p class="text-sm text-muted" style="margin-bottom:0.75rem">
            If your role was changed in the database, click to reload your permissions
            without signing out.
          </p>
          <button class="btn btn-secondary btn-sm" (click)="reloadPermissions()"
                  [disabled]="reloading()">
            @if (reloading()) { <span class="loading-spinner"></span> }
            ⟳ Reload permissions
          </button>
          @if (reloadMsg()) {
            <div class="text-sm" style="margin-top:0.5rem;color:var(--success)">
              ✓ {{ reloadMsg() }}
            </div>
          }
        </div>

        <p class="text-sm text-muted" style="margin-bottom:1rem">
          Sign out of this browser session.
        </p>
        <button class="btn btn-danger" (click)="signOut()">Sign Out</button>
      </div>
    </div>
  `
})
export class ProfileComponent {
  fullName        = this.auth.currentUser()?.full_name ?? '';
  newPassword     = '';
  confirmPassword = '';
  saving          = signal(false);
  changingPw      = signal(false);
  passwordError   = signal('');

  constructor(
    public auth:    AuthService,
    private toast:  ToastService,
    private zone: NgZone,
    private supa:   SupabaseService,
    private router: Router,
  ) {}

  reloading  = signal(false);
  reloadMsg  = signal('');

  async reloadPermissions() {
    this.reloading.set(true);
    this.reloadMsg.set('');
    try {
      await this.auth.refreshProfile();
      this.reloadMsg.set(`Role: ${this.auth.currentUser()?.role}`);
      setTimeout(() => this.reloadMsg.set(''), 3000);
    } finally {
      this.reloading.set(false);
    }
  }

  async signOut() {
    await this.auth.signOut();
    this.router.navigate(['/auth/login']);
  }

  initials(): string {
    const name  = this.auth.currentUser()?.full_name;
    const email = this.auth.currentUser()?.email ?? '';
    if (name) return name.split(' ').map((w: string) => w[0]).join('').toUpperCase().slice(0,2);
    return email.slice(0,2).toUpperCase();
  }

  async saveProfile() {
    this.saving.set(true);
    try {
      await this.auth.updateProfile({ full_name: this.fullName });
      this.toast.success('Profile updated');
    } catch (e: any) {
      this.toast.error('Failed to save: ' + e.message);
    } finally {
      this.saving.set(false);
    }
  }

  async changePassword() {
    this.passwordError.set('');
    if (!this.newPassword) { this.passwordError.set('Enter a new password'); return; }
    if (this.newPassword.length < 8) { this.passwordError.set('Password must be at least 8 characters'); return; }
    if (this.newPassword !== this.confirmPassword) { this.passwordError.set('Passwords do not match'); return; }
    this.changingPw.set(true);
    try {
      const { error } = await this.zone.runOutsideAngular(() =>
        this.supa.auth.updateUser({ password: this.newPassword })
      );
      if (error) throw error;
      this.newPassword = '';
      this.confirmPassword = '';
      this.toast.success('Password updated successfully');
    } catch (e: any) {
      this.passwordError.set(e.message || 'Password change failed');
    } finally {
      this.changingPw.set(false);
    }
  }
}
