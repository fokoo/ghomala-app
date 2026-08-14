import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LessonItem } from '../shared/models';

export type LessonConflictChoice = 'keep-existing' | 'replace' | 'keep-both' | 'stop';

export interface LessonConflict {
  incoming: LessonItem;
  incomingChapterTitle: string;
  existing: LessonItem;
  existingChapterTitle: string;
}

@Component({
  selector: 'app-lesson-conflict-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  styles: [`
    .overlay { position:fixed;inset:0;z-index:1000;background:rgba(0,0,0,.65);
               display:flex;align-items:center;justify-content:center;padding:1rem }
    .modal   { background:var(--bg-card);border:1px solid var(--border-light);
               border-radius:var(--radius-lg);box-shadow:var(--shadow-lg);
               width:100%;max-width:720px;padding:1.5rem;max-height:85vh;overflow-y:auto }
    .lbox    { background:var(--bg-elevated);border:1px solid var(--border);
               border-radius:var(--radius);padding:.875rem 1rem }
    .llabel  { font-size:.65rem;text-transform:uppercase;letter-spacing:.1em;
               color:var(--text-muted);margin-bottom:6px }
    .ltitle  { font-size:1rem;font-weight:700;font-family:var(--font-display) }
    .lmeta   { font-size:.78rem;color:var(--text-secondary);margin-top:4px }
    .btn-row { display:flex;gap:.625rem;flex-wrap:wrap;margin-top:1.25rem }
    .aall    { font-size:.72rem;color:var(--text-muted);display:flex;
               align-items:center;gap:6px;margin-top:.75rem;cursor:pointer }
  `],
  template: `
    @if (visible && conflict) {
      <div class="overlay">
        <div class="modal">
          <div style="font-size:1rem;font-weight:700;margin-bottom:.25rem;color:var(--amber)">
            ⚠ Matching lesson title found
          </div>
          <p class="text-sm text-muted" style="margin-bottom:1rem">
            A lesson with this title already exists elsewhere. Compare them
            and decide whether to keep the existing one, replace it, or keep both.
          </p>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:.75rem;margin-bottom:.875rem">
            <div class="lbox">
              <div class="llabel">Existing — in "{{ conflict.existingChapterTitle }}"</div>
              <div class="ltitle">
                {{ conflict.existing.label_gh || conflict.existing.label_fr || conflict.existing.label_en }}
              </div>
              <div class="lmeta">{{ conflict.existing.parts.length }} part(s)</div>
            </div>

            <div class="lbox" style="border-color:var(--amber)">
              <div class="llabel">Incoming — in "{{ conflict.incomingChapterTitle }}"</div>
              <div class="ltitle">
                {{ conflict.incoming.label_gh || conflict.incoming.label_fr || conflict.incoming.label_en }}
              </div>
              <div class="lmeta">{{ conflict.incoming.parts.length }} part(s)</div>
            </div>
          </div>

          <div class="btn-row">
            <button class="btn btn-secondary" (click)="choose('keep-existing')">
              Keep Existing
              <span style="font-size:.68rem;font-weight:400;margin-left:4px;
                           color:var(--text-muted)">discard incoming</span>
            </button>
            <button class="btn btn-secondary" (click)="choose('replace')">
              ↺ Replace
              <span style="font-size:.68rem;font-weight:400;margin-left:4px;
                           color:var(--text-muted)">remove existing, keep incoming</span>
            </button>
            <button class="btn btn-secondary" (click)="choose('keep-both')">
              ⊕ Keep Both
              <span style="font-size:.68rem;font-weight:400;margin-left:4px;
                           color:var(--text-muted)">no changes, both remain</span>
            </button>
            <button class="btn btn-ghost" style="color:var(--danger)"
                    (click)="choose('stop')">✕ Stop import</button>
          </div>

          <label class="aall">
            <input type="checkbox" [(ngModel)]="applyToAll">
            Apply this choice to all remaining lesson-title conflicts
          </label>
        </div>
      </div>
    }
  `
})
export class LessonConflictModalComponent {
  @Input()  visible = false;
  @Input()  conflict: LessonConflict | null = null;
  @Output() resolved = new EventEmitter<{ choice: LessonConflictChoice; applyToAll: boolean }>();
  applyToAll = false;

  choose(choice: LessonConflictChoice) {
    this.resolved.emit({ choice, applyToAll: this.applyToAll });
    this.applyToAll = false;
  }
}
