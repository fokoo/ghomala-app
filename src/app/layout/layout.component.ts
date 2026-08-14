import { Component, computed, signal } from '@angular/core';
import { Router, RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../shared/services/auth.service';
import { CommonModule } from '@angular/common';
import { ToastContainerComponent } from '../shared/components/toast-container.component';
import { ThemePickerComponent } from '../shared/components/theme-picker.component';
import { ThemeService } from '../shared/services/theme.service';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, CommonModule, ToastContainerComponent, ThemePickerComponent],
  styles: [`
    .mobile-toggle {
      display: none;
      position: fixed;
      top: 1rem;
      left: 1rem;
      z-index: 150;
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 0.5rem 0.625rem;
      cursor: pointer;
      color: var(--text-primary);
      font-size: 1.1rem;
      line-height: 1;
    }
    .sidebar-overlay {
      display: none;
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.5);
      z-index: 99;
    }
    @media (max-width: 768px) {
      .mobile-toggle { display: flex; align-items: center; justify-content: center; }
      .sidebar-overlay.open { display: block; }
    }
  `],
  template: `
    <!-- Mobile hamburger -->
    <button class="mobile-toggle" (click)="sidebarOpen.set(true)" aria-label="Open menu">☰</button>

    <!-- Mobile overlay backdrop -->
    <div class="sidebar-overlay" [class.open]="sidebarOpen()"
         (click)="sidebarOpen.set(false)"></div>

    <div class="app-shell">
      <!-- Sidebar -->
      <aside class="sidebar" [class.open]="sidebarOpen()">
        <div class="sidebar-logo">
          <span class="logo-text">Ghomala'</span>
          <span class="logo-sub">Dictionary Admin</span>
        </div>

        <nav class="nav-section">
          <div class="nav-section-title">Overview</div>
          <a routerLink="/dashboard" routerLinkActive="active" class="nav-item"
             (click)="sidebarOpen.set(false)">
            <span class="nav-icon">◈</span> Dashboard
          </a>
        </nav>

        <nav class="nav-section">
          <div class="nav-section-title">Dictionary</div>
          <a routerLink="/words" routerLinkActive="active"
             [routerLinkActiveOptions]="{exact:true}" class="nav-item"
             (click)="sidebarOpen.set(false)">
            <span class="nav-icon">◇</span> Word List
          </a>
          @if (auth.isEditor()) {
            <a routerLink="/words/new" routerLinkActive="active" class="nav-item"
               (click)="sidebarOpen.set(false)">
              <span class="nav-icon">＋</span> Add Word
            </a>
            <a routerLink="/words/next-audio" routerLinkActive="active" class="nav-item"
               (click)="sidebarOpen.set(false)">
              <span class="nav-icon">♫</span> Record Audio
            </a>
            <a routerLink="/import-export" routerLinkActive="active" class="nav-item"
               (click)="sidebarOpen.set(false)">
              <span class="nav-icon">⇅</span> Import / Export
            </a>
          }
        </nav>

        <nav class="nav-section">
          <div class="nav-section-title">Lessons</div>
          <a routerLink="/lessons" routerLinkActive="active"
             [routerLinkActiveOptions]="{exact:true}" class="nav-item"
             (click)="sidebarOpen.set(false)">
            <span class="nav-icon">◈</span> Lesson List
          </a>
          @if (auth.isEditor()) {
            <a routerLink="/lessons/new" routerLinkActive="active" class="nav-item"
               (click)="sidebarOpen.set(false)">
              <span class="nav-icon">＋</span> Add Lesson
            </a>
          }
        </nav>

        <nav class="nav-section">
          <div class="nav-section-title">Literature</div>
          <a routerLink="/literature" routerLinkActive="active"
             [routerLinkActiveOptions]="{exact:true}" class="nav-item"
             (click)="sidebarOpen.set(false)">
            <span class="nav-icon">📖</span> Literature List
          </a>
          @if (auth.isEditor()) {
            <a routerLink="/literature/new" routerLinkActive="active" class="nav-item"
               (click)="sidebarOpen.set(false)">
              <span class="nav-icon">＋</span> Add Entry
            </a>
          }
        </nav>

        @if (auth.isAdmin()) {
          <nav class="nav-section">
            <div class="nav-section-title">Administration</div>
            <a routerLink="/admin" routerLinkActive="active" class="nav-item"
               (click)="sidebarOpen.set(false)">
              <span class="nav-icon">⚙</span> Admin Panel
            </a>
          </nav>
        }

        <div class="sidebar-footer">
          <a routerLink="/profile" class="user-info"
             style="text-decoration:none;cursor:pointer;display:flex;align-items:center;gap:0.75rem"
             (click)="sidebarOpen.set(false)">
            <div class="user-avatar">{{ initials() }}</div>
            <div>
              <div class="user-name">{{ displayName() }}</div>
              <div class="user-role">{{ auth.currentUser()?.role }}</div>
            </div>
          </a>
          <button class="btn btn-ghost btn-sm"
                  style="margin-top:0.5rem;width:100%;justify-content:center"
                  (click)="signOut()">
            Sign out
          </button>
          <div style="margin-top:0.5rem">
            <app-theme-picker />
          </div>
        </div>
      </aside>

      <!-- Main content area -->
      <main class="main-content">
        <router-outlet />
      </main>
    </div>

    <!-- Global toast notifications -->
    <app-toast-container />
  `
})
export class LayoutComponent {
  sidebarOpen = signal(false);

  constructor(public auth: AuthService, private router: Router, public theme: ThemeService) {}

  async signOut() {
    await this.auth.signOut();
    this.router.navigate(['/auth/login']);
  }

  initials = computed(() => {
    const name  = this.auth.currentUser()?.full_name;
    const email = this.auth.currentUser()?.email ?? '';
    if (name) return name.split(' ').map((w: string) => w[0]).join('').toUpperCase().slice(0, 2);
    return email.slice(0, 2).toUpperCase();
  });

  displayName = computed(() => {
    const name  = this.auth.currentUser()?.full_name;
    const email = this.auth.currentUser()?.email ?? '';
    return name || email.split('@')[0];
  });
}
