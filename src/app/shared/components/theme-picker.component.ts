import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ThemeService, THEMES } from '../services/theme.service';

@Component({
  selector: 'app-theme-picker',
  standalone: true,
  imports: [CommonModule],
  styles: [`
    .picker-wrap {
      position: relative;
      display: inline-block;
    }
    .picker-btn {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.4rem 0.75rem;
      background: var(--bg-elevated);
      border: 1px solid var(--border-light);
      border-radius: var(--radius);
      color: var(--text-secondary);
      cursor: pointer;
      font-size: 0.8rem;
      font-family: var(--font-body);
      transition: all 0.15s;
      width: 100%;
    }
    .picker-btn:hover { border-color: var(--amber); color: var(--amber); }
    .swatch {
      width: 12px; height: 12px;
      border-radius: 50%;
      background: var(--amber);
      flex-shrink: 0;
    }
    .dropdown {
      position: absolute;
      bottom: calc(100% + 6px);
      left: 0;
      background: var(--bg-card);
      border: 1px solid var(--border-light);
      border-radius: var(--radius-lg);
      box-shadow: var(--shadow-lg);
      padding: 0.5rem;
      min-width: 160px;
      z-index: 500;
    }
    .theme-option {
      display: flex;
      align-items: center;
      gap: 0.625rem;
      padding: 0.5rem 0.625rem;
      border-radius: var(--radius);
      cursor: pointer;
      font-size: 0.8rem;
      color: var(--text-secondary);
      transition: all 0.15s;
    }
    .theme-option:hover { background: var(--bg-elevated); color: var(--text-primary); }
    .theme-option.active { color: var(--amber); font-weight: 600; }
    .dot {
      width: 14px; height: 14px;
      border-radius: 50%;
      flex-shrink: 0;
      border: 2px solid transparent;
    }
    .theme-option.active .dot { border-color: var(--amber); }
  `],
  template: `
    <div class="picker-wrap">
      <button class="picker-btn" (click)="open = !open" type="button">
        <span class="swatch"></span>
        Theme
        <span style="margin-left:auto;opacity:0.5">{{ open ? '▲' : '▼' }}</span>
      </button>

      @if (open) {
        <!-- Backdrop to close -->
        <div style="position:fixed;inset:0;z-index:499"
             (click)="open = false"></div>

        <div class="dropdown">
          @for (t of themes; track t.key) {
            <div class="theme-option" [class.active]="themeSvc.currentTheme() === t.key"
                 (click)="select(t.key)">
              <span class="dot" [style.background]="dotColor(t)"></span>
              {{ t.label }}
              @if (themeSvc.currentTheme() === t.key) {
                <span style="margin-left:auto">✓</span>
              }
            </div>
          }
        </div>
      }
    </div>
  `
})
export class ThemePickerComponent {
  themes  = THEMES;
  open    = false;

  constructor(public themeSvc: ThemeService) {}

  select(key: string) {
    this.themeSvc.applyTheme(key);
    this.open = false;
  }

  dotColor(t: typeof THEMES[0]): string {
    return t.vars['--amber'];
  }
}
