import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * Reusable confirmation modal.
 * Usage:
 *   <app-confirm-modal
 *     [visible]="showConfirm"
 *     title="Delete word?"
 *     message="This cannot be undone."
 *     confirmLabel="Delete"
 *     [danger]="true"
 *     (confirmed)="doDelete()"
 *     (cancelled)="showConfirm = false"
 *   />
 */
@Component({
  selector: 'app-confirm-modal',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (visible) {
      <div class="modal-overlay" (click)="onOverlayClick($event)">
        <div class="modal" style="max-width:420px" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h3 style="font-size:1rem">{{ title }}</h3>
            <button class="btn btn-ghost btn-sm btn-icon" (click)="cancelled.emit()">✕</button>
          </div>
          @if (message) {
            <div class="modal-body">
              <p style="color:var(--text-secondary);font-size:0.9rem">{{ message }}</p>
            </div>
          }
          <div class="modal-footer">
            <button class="btn btn-secondary" (click)="cancelled.emit()">Cancel</button>
            <button
              class="btn"
              [class]="danger ? 'btn-danger' : 'btn-primary'"
              (click)="confirmed.emit()"
            >
              {{ confirmLabel || 'Confirm' }}
            </button>
          </div>
        </div>
      </div>
    }
  `
})
export class ConfirmModalComponent {
  @Input() visible      = false;
  @Input() title        = 'Are you sure?';
  @Input() message      = '';
  @Input() confirmLabel = 'Confirm';
  @Input() danger       = false;

  @Output() confirmed = new EventEmitter<void>();
  @Output() cancelled = new EventEmitter<void>();

  onOverlayClick(e: MouseEvent) {
    this.cancelled.emit();
  }
}
