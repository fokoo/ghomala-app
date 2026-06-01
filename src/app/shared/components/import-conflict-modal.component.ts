import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Word } from '../models';

export type ConflictChoice = 'merge' | 'replace' | 'skip' | 'stop';
export interface ImportConflict { incoming: Partial<Word>; existing: Word; }

@Component({
  selector: 'app-import-conflict-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  styles: [`
    .overlay { position:fixed;inset:0;z-index:1000;background:rgba(0,0,0,.65);
               display:flex;align-items:center;justify-content:center;padding:1rem }
    .modal   { background:var(--bg-card);border:1px solid var(--border-light);
               border-radius:var(--radius-lg);box-shadow:var(--shadow-lg);
               width:100%;max-width:620px;padding:1.5rem }
    .wbox    { background:var(--bg-elevated);border:1px solid var(--border);
               border-radius:var(--radius);padding:.75rem 1rem }
    .wlabel  { font-size:.65rem;text-transform:uppercase;letter-spacing:.1em;
               color:var(--text-muted);margin-bottom:4px }
    .wword   { font-size:1.05rem;font-weight:700;font-family:var(--font-display) }
    .wmeta   { font-size:.75rem;color:var(--text-secondary);margin-top:3px }
    .btn-row { display:flex;gap:.625rem;flex-wrap:wrap;margin-top:1.25rem }
    .aall    { font-size:.72rem;color:var(--text-muted);display:flex;
               align-items:center;gap:6px;margin-top:.75rem;cursor:pointer }
  `],
  template: `
    @if (visible && conflict) {
      <div class="overlay">
        <div class="modal">
          <div style="font-size:1rem;font-weight:700;margin-bottom:.25rem;color:var(--amber)">
            ⚠ Duplicate word
          </div>
          <p class="text-sm text-muted" style="margin-bottom:1rem">
            A word with the same Ghomala' text already exists.
          </p>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:.75rem;margin-bottom:.875rem">
            <div class="wbox">
              <div class="wlabel">Existing (in DB)</div>
              <div class="wword">{{ conflict.existing.word_ghomala }}</div>
              <div class="wmeta">{{ conflict.existing.words_french?.join(', ') }}</div>
              <div class="wmeta" style="font-size:.68rem;color:var(--text-muted);margin-top:4px">
                id_ghom: {{ conflict.existing.id_ghom ?? '—' }}
              </div>
            </div>
            <div class="wbox" style="border-color:var(--amber)">
              <div class="wlabel">Incoming (from import)</div>
              <div class="wword">{{ conflict.incoming.word_ghomala }}</div>
              <div class="wmeta">{{ conflict.incoming.words_french?.join(', ') }}</div>
              <div class="wmeta" style="font-size:.68rem;color:var(--text-muted);margin-top:4px">
                audio: {{ conflict.incoming.audio_ghomala ? '✓' : '—' }}
              </div>
            </div>
          </div>

          <div class="btn-row">
            <button class="btn btn-secondary" (click)="choose('merge')">
              ⊕ Merge
              <span style="font-size:.68rem;font-weight:400;margin-left:4px;
                           color:var(--text-muted)">combine translations</span>
            </button>
            <button class="btn btn-secondary" (click)="choose('replace')">
              ↺ Replace
              <span style="font-size:.68rem;font-weight:400;margin-left:4px;
                           color:var(--text-muted)">overwrite existing</span>
            </button>
            <button class="btn btn-ghost" (click)="choose('skip')">Skip</button>
            <button class="btn btn-ghost" style="color:var(--danger)"
                    (click)="choose('stop')">✕ Stop import</button>
          </div>

          <label class="aall">
            <input type="checkbox" [(ngModel)]="applyToAll">
            Apply this choice to all remaining conflicts
          </label>
        </div>
      </div>
    }
  `
})
export class ImportConflictModalComponent {
  @Input()  visible  = false;
  @Input()  conflict: ImportConflict | null = null;
  @Output() resolved = new EventEmitter<{ choice: ConflictChoice; applyToAll: boolean }>();
  applyToAll = false;

  choose(choice: ConflictChoice) {
    this.resolved.emit({ choice, applyToAll: this.applyToAll });
    this.applyToAll = false;
  }
}
