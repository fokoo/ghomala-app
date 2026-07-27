import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../shared/services/auth.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="auth-page">
      <div class="auth-card">
        <div class="auth-logo">
          <span style="font-family:var(--font-display);font-size:1.5rem;font-weight:700">
            Ghomala' Admin
          </span>
        </div>
        <h1 class="auth-title">Create Account</h1>

        @if (error()) {
          <div class="alert alert-error" style="margin-bottom:1rem">{{ error() }}</div>
        }
        @if (success()) {
          <div class="alert alert-success" style="margin-bottom:1rem">
            Account created! You can now sign in.
            An admin must set your role before you can edit content.
          </div>
        }

        <div class="form-group">
          <label>Full Name</label>
          <input [(ngModel)]="fullName" placeholder="Your name" (keyup.enter)="register()">
        </div>
        <div class="form-group">
          <label>Email</label>
          <input type="email" [(ngModel)]="email" placeholder="you@example.com" (keyup.enter)="register()">
        </div>
        <div class="form-group">
          <label>Password</label>
          <input type="password" [(ngModel)]="password" placeholder="Min. 6 characters" (keyup.enter)="register()">
        </div>

        <button class="btn btn-primary"
                style="width:100%;justify-content:center;margin-top:.5rem"
                (click)="register()" [disabled]="loading() || success()">
          @if (loading()) { <span class="loading-spinner"></span> }
          Create Account
        </button>

        <p style="text-align:center;margin-top:1.25rem;font-size:0.85rem;color:var(--text-muted)">
          Already have an account?
          <a routerLink="/auth/login" style="color:var(--amber)">Sign in</a>
        </p>
      </div>
    </div>
  `
})
export class RegisterComponent {
  fullName = '';
  email    = '';
  password = '';
  loading  = signal(false);
  error    = signal('');
  success  = signal(false);

  constructor(private auth: AuthService, private router: Router) {}

  async register() {
    if (!this.email || !this.password || !this.fullName) {
      this.error.set('All fields are required.');
      return;
    }
    if (this.password.length < 6) {
      this.error.set('Password must be at least 6 characters.');
      return;
    }
    this.loading.set(true);
    this.error.set('');
    try {
      await this.auth.signUp(this.email, this.password, this.fullName);
      this.success.set(true);
      setTimeout(() => this.router.navigate(['/auth/login']), 2500);
    } catch (e: any) {
      const msg = e?.code === 'auth/email-already-in-use'
        ? 'An account with this email already exists.'
        : e?.message ?? 'Registration failed.';
      this.error.set(msg);
    } finally {
      this.loading.set(false);
    }
  }
}
