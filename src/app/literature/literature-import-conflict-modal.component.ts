import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Literature } from '../shared/models';

export type LitConflictChoice = 'keep-existing' | 'replace' | 'skip' | 'stop';
export interface LitConflict { incoming: Literature; existing: Literature; }

@Component({
  selector: 'app-literature-conflict-modal',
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
    .lblock  { font-size:.78rem;color:var(--text-muted);margin-top:8px;
               padding-top:8px;border-top:1px solid var(--border);
               max-height:120px;overflow-y:auto;white-space:pre-wrap }
    .btn-row { display:flex;gap:.625rem;flex-wrap:wrap;margin-top:1.25rem }
    .aall    { font-size:.72rem;color:var(--text-muted);display:flex;
               align-items:center;gap:6px;margin-top:.75rem;cursor:pointer }
  `],
  template: `
    @if (visible && conflict) {
      <div class="overlay">
        <div class="modal">
          <div style="font-size:1rem;font-weight:700;margin-bottom:.25rem;color:var(--amber)">
            ⚠ Matching title found
          </div>
          <p class="text-sm text-muted" style="margin-bottom:1rem">
            An existing literature entry has a title that matches this import row.
            Compare them and choose what to do.
          </p>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:.75rem;margin-bottom:.875rem">
            <div class="lbox">
              <div class="llabel">Existing (in database)</div>
              <span class="badge badge-muted" style="margin-bottom:6px">{{ conflict.existing.type }}</span>
              <div class="ltitle">
                {{ conflict.existing.title_gh || conflict.existing.title_fr || conflict.existing.title_en }}
              </div>
              <div class="lmeta">
                @if (conflict.existing.source_fr || conflict.existing.source_gh) {
                  — {{ conflict.existing.source_fr || conflict.existing.source_gh }}
                }
              </div>
              <div class="lmeta">{{ conflict.existing.blocks.length }} block(s)</div>
              @if (conflict.existing.blocks[0]) {
                <div class="lblock">{{ blockPreview(conflict.existing) }}</div>
              }
            </div>

            <div class="lbox" style="border-color:var(--amber)">
              <div class="llabel">Incoming (from import)</div>
              <span class="badge badge-warning" style="margin-bottom:6px">{{ conflict.incoming.type }}</span>
              <div class="ltitle">
                {{ conflict.incoming.title_gh || conflict.incoming.title_fr || conflict.incoming.title_en }}
              </div>
              <div class="lmeta">
                @if (conflict.incoming.source_fr || conflict.incoming.source_gh) {
                  — {{ conflict.incoming.source_fr || conflict.incoming.source_gh }}
                }
              </div>
              <div class="lmeta">{{ conflict.incoming.blocks.length }} block(s)</div>
              @if (conflict.incoming.blocks[0]) {
                <div class="lblock">{{ blockPreview(conflict.incoming) }}</div>
              }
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
                           color:var(--text-muted)">overwrite with incoming</span>
            </button>
            <button class="btn btn-ghost" (click)="choose('skip')">Skip</button>
            <button class="btn btn-ghost" style="color:var(--danger)"
                    (click)="choose('stop')">✕ Stop import</button>
          </div>

          <label class="aall">
            <input type="checkbox" [(ngModel)]="applyToAll">
            Apply this choice to all remaining title conflicts
          </label>
        </div>
      </div>
    }
  `
})
export class LiteratureConflictModalComponent {
  @Input()  visible = false;
  @Input()  conflict: LitConflict | null = null;
  @Output() resolved = new EventEmitter<{ choice: LitConflictChoice; applyToAll: boolean }>();
  applyToAll = false;

  blockPreview(lit: Literature): string {
    return lit.blocks
      .slice(0, 3)
      .map(b => b.text_gh || b.text_fr || b.text_en || '')
      .filter(Boolean)
      .join('\n');
  }

  choose(choice: LitConflictChoice) {
    this.resolved.emit({ choice, applyToAll: this.applyToAll });
    this.applyToAll = false;
  }
}
