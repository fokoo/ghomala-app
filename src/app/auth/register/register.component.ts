import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../shared/services/auth.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [FormsModule, CommonModule, RouterLink],
  template: `
    <div class="auth-page">
      <div class="auth-card">
        <div class="auth-logo">
          <div class="auth-logo-text">Ghomala'</div>
          <div class="auth-logo-sub">Dictionary Platform</div>
        </div>

        <h2 style="font-size:1.25rem;margin-bottom:1.5rem;text-align:center">Create Account</h2>

        @if (error()) {
          <div class="alert alert-error" style="margin-bottom:1rem">{{ error() }}</div>
        }
        @if (success()) {
          <div class="alert alert-success" style="margin-bottom:1rem">{{ success() }}</div>
        }

        <div class="form-group" style="margin-bottom:1rem">
          <label>Full Name</label>
          <input type="text" [(ngModel)]="fullName" placeholder="Your name">
        </div>

        <div class="form-group" style="margin-bottom:1rem">
          <label>Email</label>
          <input type="email" [(ngModel)]="email" placeholder="you@example.com">
        </div>

        <div class="form-group" style="margin-bottom:1.5rem">
          <label>Password</label>
          <input type="password" [(ngModel)]="password" placeholder="Min. 8 characters">
        </div>

        <button class="btn btn-primary" style="width:100%;justify-content:center" (click)="register()" [disabled]="loading()">
          @if (loading()) { <span class="loading-spinner"></span> }
          Create Account
        </button>

        <p style="text-align:center;margin-top:1.25rem;font-size:0.875rem;color:var(--text-muted)">
          Already have an account? <a routerLink="/auth/login">Sign in</a>
        </p>
      </div>
    </div>
  `
})
export class RegisterComponent {
  fullName = '';
  email = '';
  password = '';
  error = signal('');
  success = signal('');
  loading = signal(false);

  constructor(private auth: AuthService, private router: Router) {}

  async register() {
    if (!this.email || !this.password || !this.fullName) {
      this.error.set('Please fill in all fields'); return;
    }
    if (this.password.length < 8) {
      this.error.set('Password must be at least 8 characters'); return;
    }
    this.loading.set(true);
    this.error.set('');
    try {
      await this.auth.signUp(this.email, this.password, this.fullName);
      this.success.set('Account created! Check your email to confirm, then sign in.');
    } catch (e: any) {
      this.error.set(e.message || 'Registration failed');
    } finally {
      this.loading.set(false);
    }
  }
}
