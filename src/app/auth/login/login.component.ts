import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../shared/services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, CommonModule, RouterLink],
  template: `
    <div class="auth-page">
      <div class="auth-card">
        <div class="auth-logo">
          <div class="auth-logo-text">Ghomala'</div>
          <div class="auth-logo-sub">Dictionary Admin Platform</div>
        </div>

        <h2 style="font-size:1.25rem;margin-bottom:1.5rem;text-align:center;
                   font-family:var(--font-display)">Welcome back</h2>

        @if (error()) {
          <div class="alert" [class]="isIdleMessage() ? 'alert-warning' : 'alert-error'"
               style="margin-bottom:1rem">
            <span>{{ isIdleMessage() ? '⏱' : '✕' }}</span>
            <span>{{ error() }}</span>
          </div>
        }

        <div class="form-group" style="margin-bottom:1rem">
          <label>Email address</label>
          <input type="email" [(ngModel)]="email" placeholder="you@example.com"
                 autocomplete="email" (keydown.enter)="login()">
        </div>

        <div class="form-group" style="margin-bottom:1.5rem">
          <label>Password</label>
          <input type="password" [(ngModel)]="password" placeholder="••••••••"
                 autocomplete="current-password" (keydown.enter)="login()">
        </div>

        <button class="btn btn-primary btn-lg"
                style="width:100%;justify-content:center"
                (click)="login()" [disabled]="loading()">
          @if (loading()) { <span class="loading-spinner"></span> }
          Sign In
        </button>

        <p style="text-align:center;margin-top:1.25rem;font-size:0.875rem;
                  color:var(--text-muted)">
          Don't have an account? <a routerLink="/auth/register">Register</a>
        </p>
      </div>
    </div>
  `,
})
export class LoginComponent {
  email    = '';
  password = '';
  error    = signal('');
  loading  = signal(false);

  private returnUrl: string;

  constructor(
    private auth:   AuthService,
    private router: Router,
    private route:  ActivatedRoute,
  ) {
    this.returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') || '/dashboard';
    if (this.route.snapshot.queryParamMap.get('reason') === 'idle') {
      this.error.set('You were signed out after 10 minutes of inactivity.');
    }
  }

  isIdleMessage(): boolean {
    return this.error().includes('inactivity');
  }

  async login() {
    if (!this.email || !this.password) {
      this.error.set('Please fill in all fields');
      return;
    }
    this.loading.set(true);
    this.error.set('');
    try {
      await this.auth.signIn(this.email, this.password);
      await this.router.navigateByUrl(this.returnUrl);
    } catch (e: any) {
      this.error.set(e.message || 'Login failed. Check your credentials.');
    } finally {
      this.loading.set(false);
    }
  }
}
