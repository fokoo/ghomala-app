import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../shared/services/auth.service';

@Component({
  selector: 'app-login',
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
        <h1 class="auth-title">Sign in</h1>

        @if (idleReason()) {
          <div class="alert alert-warning" style="margin-bottom:1rem">
            <span>⏱</span> Signed out due to inactivity.
          </div>
        }

        @if (error()) {
          <div class="alert alert-error" style="margin-bottom:1rem">{{ error() }}</div>
        }

        <div class="form-group">
          <label>Email</label>
          <input type="email" [(ngModel)]="email"
                 placeholder="you@example.com"
                 (keyup.enter)="login()">
        </div>
        <div class="form-group">
          <label>Password</label>
          <input type="password" [(ngModel)]="password"
                 placeholder="••••••••"
                 (keyup.enter)="login()">
        </div>

        <button class="btn btn-primary" style="width:100%;justify-content:center;margin-top:.5rem"
                (click)="login()" [disabled]="loading()">
          @if (loading()) { <span class="loading-spinner"></span> }
          Sign in
        </button>

        <p style="text-align:center;margin-top:1.25rem;font-size:0.85rem;color:var(--text-muted)">
          No account?
          <a routerLink="/auth/register" style="color:var(--amber)">Register</a>
        </p>
      </div>
    </div>
  `
})
export class LoginComponent {
  email    = '';
  password = '';
  loading  = signal(false);
  error    = signal('');
  idleReason = signal(false);

  private returnUrl = '/dashboard';

  constructor(
    private auth:   AuthService,
    private router: Router,
    private route:  ActivatedRoute,
  ) {
    this.returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') ?? '/dashboard';
    this.idleReason.set(this.route.snapshot.queryParamMap.get('reason') === 'idle');
  }

  async login() {
    if (!this.email || !this.password) {
      this.error.set('Please enter email and password.');
      return;
    }
    this.loading.set(true);
    this.error.set('');
    try {
      await this.auth.signIn(this.email, this.password);
      await this.router.navigateByUrl(this.returnUrl);
    } catch (e: any) {
      const msg = e?.code === 'auth/invalid-credential' || e?.code === 'auth/user-not-found'
        ? 'Invalid email or password.'
        : e?.message ?? 'Sign in failed.';
      this.error.set(msg);
    } finally {
      this.loading.set(false);
    }
  }
}
