import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ToastService } from '../services/toast.service';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  imports: [CommonModule],
  styles: [`
    .toast-wrap {
      position: fixed;
      bottom: 1.5rem;
      right: 1.5rem;
      z-index: 9999;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      pointer-events: none;
    }
    .toast {
      display: flex;
      align-items: flex-start;
      gap: 0.75rem;
      background: var(--bg-card);
      border: 1px solid var(--border-light);
      border-radius: var(--radius-lg);
      padding: 0.875rem 1rem;
      min-width: 280px;
      max-width: 400px;
      box-shadow: var(--shadow-lg);
      pointer-events: all;
      animation: toast-in 0.2s ease;
    }
    @keyframes toast-in {
      from { opacity: 0; transform: translateY(8px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    .toast-success { border-left: 3px solid var(--success); }
    .toast-error   { border-left: 3px solid var(--danger); }
    .toast-warning { border-left: 3px solid var(--warning); }
    .toast-info    { border-left: 3px solid var(--info); }
    .toast-icon    { font-size: 1.1rem; flex-shrink: 0; margin-top: 1px; }
    .toast-msg     { font-size: 0.875rem; flex: 1; }
    .toast-close   { cursor: pointer; opacity: 0.5; font-size: 1rem; line-height: 1; flex-shrink: 0; }
    .toast-close:hover { opacity: 1; }
  `],
  template: `
    <div class="toast-wrap">
      @for (t of toastSvc.toasts(); track t.id) {
        <div class="toast" [class]="'toast-' + t.type">
          <span class="toast-icon">
            @switch (t.type) {
              @case ('success') { ✓ }
              @case ('error')   { ✕ }
              @case ('warning') { ⚠ }
              @default          { ◈ }
            }
          </span>
          <span class="toast-msg">{{ t.message }}</span>
          <span class="toast-close" (click)="toastSvc.dismiss(t.id)">×</span>
        </div>
      }
    </div>
  `
})
export class ToastContainerComponent {
  constructor(public toastSvc: ToastService) {}
}
