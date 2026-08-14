import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LiteratureService } from '../../shared/services/literature.service';
import { AuthService } from '../../shared/services/auth.service';
import { ToastService } from '../../shared/services/toast.service';
import { ConfirmModalComponent } from '../../shared/components/confirm-modal.component';
import { Literature, LiteratureBlock, LiteratureBlockType } from '../../shared/models';
import {
  LiteratureConflictModalComponent,
  LitConflict,
  LitConflictChoice,
} from '../literature-import-conflict-modal.component';

/**
 * Parses one language's packed text into blocks using explicit markers:
 *   "## Some text"  → subtitle block
 *   "# Some text"   → new paragraph block
 *   (any other line) → continuation of the CURRENT block, appended
 *
 * This avoids relying on blank-line detection, which Excel/Sheets cells
 * handle inconsistently. Check "##" before "#" since "##" also starts
 * with a single "#" character.
 */
function parseLiteratureText(raw: string | undefined): { type: LiteratureBlockType; text: string }[] {
  if (!raw?.trim()) return [];
  const lines = raw.split(/\r?\n/);
  const out: { type: LiteratureBlockType; text: string }[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('##')) {
      out.push({ type: 'subtitle', text: line.slice(2).trim() });
    } else if (line.startsWith('#')) {
      out.push({ type: 'paragraph', text: line.slice(1).trim() });
    } else if (out.length) {
      // Continuation line — append to the current block's text
      out[out.length - 1].text += ' ' + line;
    } else {
      // No marker yet and no current block — treat as an implicit first paragraph
      out.push({ type: 'paragraph', text: line });
    }
  }
  return out;
}

@Component({
  selector: 'app-literature-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, ConfirmModalComponent, LiteratureConflictModalComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>Literature</h1>
        <p class="text-muted text-sm" style="margin-top:.25rem">
          {{ items().length }} entries
        </p>
      </div>
      <div class="flex gap-2" style="flex-wrap:wrap">
        @if (auth.isEditor()) {
          <input type="file" accept=".xlsx,.xls"
                 (change)="onImportExcel($event)"
                 style="display:none" #importInput>
          <button class="btn btn-secondary btn-sm" (click)="importInput.click()"
                  [disabled]="importing()">
            @if (importing()) { <span class="loading-spinner"></span> } @else { ⬆ }
            Import Excel
          </button>
          <button class="btn btn-secondary btn-sm" (click)="downloadSample()">
            ⬇ Sample sheet
          </button>
          <a routerLink="/literature/new" class="btn btn-primary btn-sm">＋ New Entry</a>
        }
      </div>
    </div>

    <div class="page-content">
      <div class="form-group" style="max-width:320px;margin-bottom:1.25rem">
        <input [(ngModel)]="filterText" placeholder="Filter by type or topic…">
      </div>

      @if (loading()) {
        <div class="loading-overlay"><div class="loading-spinner"></div></div>
      } @else if (!filtered().length) {
        <div class="card" style="text-align:center;padding:4rem">
          <p class="text-muted">No literature entries yet.</p>
          @if (auth.isEditor()) {
            <a routerLink="/literature/new" class="btn btn-primary" style="margin-top:1rem">
              ＋ Create First Entry
            </a>
          }
        </div>
      } @else {
        @for (item of filtered(); track item.id) {
          <div class="card" style="margin-bottom:1rem">
            <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:1rem">
              <div style="flex:1;min-width:0">
                <span class="badge badge-info" style="margin-bottom:6px">
                  {{ item.topic_fr || item.topic_gh || item.topic_en || item.type }}
                </span>
                <div style="font-weight:700;font-size:1rem;font-family:var(--font-display)">
                  {{ item.title_gh || item.title_fr || item.title_en }}
                </div>
                @if (item.title_fr && item.title_gh) {
                  <div class="text-sm text-muted">{{ item.title_fr }}</div>
                }
                @if (item.source_fr || item.source_gh) {
                  <div class="text-xs text-muted" style="margin-top:2px">
                    — {{ item.source_fr || item.source_gh }}
                  </div>
                }
                <div class="text-xs text-muted" style="margin-top:4px">
                  {{ item.blocks.length }} block(s)
                  @if (item.audio_url) { · 🔊 audio }
                </div>
              </div>
              @if (auth.isEditor()) {
                <div class="flex gap-2" style="flex-shrink:0">
                  <a [routerLink]="['/literature', item.id, 'edit']" class="btn btn-secondary btn-sm">Edit</a>
                  <button class="btn btn-ghost btn-sm" style="color:var(--danger)"
                          (click)="promptDelete(item)">✕</button>
                </div>
              }
            </div>
          </div>
        }
      }
    </div>

    <app-confirm-modal
      [visible]="showDeleteConfirm()"
      title="Delete Literature Entry"
      [message]="'Delete &quot;' + (toDelete()?.title_fr || toDelete()?.title_gh || '') + '&quot;?'"
      [danger]="true"
      (confirmed)="executeDelete()"
      (cancelled)="showDeleteConfirm.set(false)" />

    <app-literature-conflict-modal
      [visible]="showConflict()"
      [conflict]="currentConflict()"
      (resolved)="onConflictResolved($event)" />
  `
})
export class LiteratureListComponent implements OnInit {
  items    = signal<Literature[]>([]);
  loading  = signal(true);
  importing = signal(false);
  filterText = '';

  showDeleteConfirm = signal(false);
  toDelete = signal<Literature | null>(null);

  showConflict    = signal(false);
  currentConflict = signal<LitConflict | null>(null);
  private conflictResolve!: (c: LitConflictChoice) => void;
  private globalChoice: LitConflictChoice | null = null;

  filtered = () => {
    const f = this.filterText.trim().toLowerCase();
    if (!f) return this.items();
    return this.items().filter(i =>
      i.type.toLowerCase().includes(f) ||
      (i.topic_gh ?? '').toLowerCase().includes(f) ||
      (i.topic_fr ?? '').toLowerCase().includes(f) ||
      (i.topic_en ?? '').toLowerCase().includes(f)
    );
  };

  constructor(
    private litSvc: LiteratureService,
    public  auth:   AuthService,
    private toast:  ToastService,
  ) {}

  async ngOnInit() {
    try {
      this.items.set(await this.litSvc.getAll());
    } catch (e: any) {
      this.toast.error('Could not load literature: ' + e.message);
    } finally {
      this.loading.set(false);
    }
  }

  promptDelete(item: Literature) {
    this.toDelete.set(item);
    this.showDeleteConfirm.set(true);
  }

  async executeDelete() {
    const item = this.toDelete();
    if (!item) return;
    this.showDeleteConfirm.set(false);
    try {
      await this.litSvc.delete(item.id);
      this.items.update(list => list.filter(i => i.id !== item.id));
      this.toast.success(`"${item.title_fr || item.title_gh}" deleted`);
    } catch (e: any) {
      this.toast.error('Delete failed: ' + e.message);
    } finally {
      this.toDelete.set(null);
    }
  }

  // ── Excel import ─────────────────────────────────────────────
  //
  // Single "Literature" sheet — one row per entry. Text is packed into
  // text_gh/text_fr/text_en columns using markers:
  //   "## Subtitle text"   → subtitle block
  //   "# Paragraph text"   → new paragraph block
  //   (unmarked line)      → continuation of the current block
  // This avoids a separate per-paragraph "Blocks" sheet, which becomes
  // unmanageable once there are many long entries (dialogue, stories).

  async onImportExcel(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    (e.target as HTMLInputElement).value = '';
    this.importing.set(true);
    try {
      const XLSX = await import('xlsx');
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });

      if (!wb.SheetNames.includes('Literature')) {
        throw new Error('Sheet must contain a "Literature" tab (see Sample sheet)');
      }

      const str = (v: any): string => {
        const s = String(v ?? '').trim();
        return (s && s.toLowerCase() !== '(blank)') ? s : '';
      };

      const litRows = XLSX.utils.sheet_to_json<any>(wb.Sheets['Literature'], { defval: '' });

      const incoming: Literature[] = [];
      let bIdx = 0;

      for (const r of litRows) {
        const id = str(r.literature_id);
        if (!id) continue;

        const ghBlocks = parseLiteratureText(str(r.text_gh));
        const frBlocks = parseLiteratureText(str(r.text_fr));
        const enBlocks = parseLiteratureText(str(r.text_en));
        const maxLen = Math.max(ghBlocks.length, frBlocks.length, enBlocks.length, 1);

        const blocks: LiteratureBlock[] = [];
        for (let i = 0; i < maxLen; i++) {
          const type = ghBlocks[i]?.type ?? frBlocks[i]?.type ?? enBlocks[i]?.type ?? 'paragraph';
          blocks.push({
            id: `b${++bIdx}`,
            type,
            text_gh: ghBlocks[i]?.text || undefined,
            text_fr: frBlocks[i]?.text || undefined,
            text_en: enBlocks[i]?.text || undefined,
          });
        }
        if (!blocks.length) blocks.push({ id: `b${++bIdx}`, type: 'paragraph' });

        incoming.push({
          id,
          type:      str(r.type),
          topic_gh:  str(r.topic_gh) || undefined,
          topic_fr:  str(r.topic_fr) || undefined,
          topic_en:  str(r.topic_en) || undefined,
          title_gh:  str(r.title_gh)  || undefined,
          title_fr:  str(r.title_fr)  || undefined,
          title_en:  str(r.title_en)  || undefined,
          source_gh: str(r.source_gh) || undefined,
          source_fr: str(r.source_fr) || undefined,
          source_en: str(r.source_en) || undefined,
          blocks,
        });
      }

      if (!incoming.length) throw new Error('No valid rows found — check the "literature_id" column');

      // Detect title collisions against existing entries so the user can
      // compare both versions and decide what to do.
      const existingEntries = await this.litSvc.getAll();
      const normTitle = (l: Literature) =>
        (l.title_gh || l.title_fr || l.title_en || '').trim().toLowerCase();
      const existingByTitle = new Map<string, Literature>();
      for (const ex of existingEntries) {
        const key = normTitle(ex);
        if (key) existingByTitle.set(key, ex);
      }

      let saved = 0, replaced = 0, keptExisting = 0, skipped = 0;
      this.globalChoice = null;

      for (const lit of incoming) {
        const key = normTitle(lit);
        const existing = key ? existingByTitle.get(key) : undefined;

        if (existing && existing.id !== lit.id) {
          const choice = await this.promptConflict(lit, existing);
          if (choice === 'stop') break;
          if (choice === 'skip')          { skipped++; continue; }
          if (choice === 'keep-existing') { keptExisting++; continue; }
          lit.id = existing.id; // replace → overwrite the matched record
          try { await this.litSvc.save(lit); replaced++; }
          catch (err: any) { this.toast.error(`Failed "${lit.id}": ${err.message}`); }
          continue;
        }

        try { await this.litSvc.save(lit); saved++; }
        catch (err: any) { this.toast.error(`Failed "${lit.id}": ${err.message}`); }
      }

      this.items.set(await this.litSvc.getAll());
      this.toast.success(
        `Imported ${saved} new` +
        (replaced ? ` · ${replaced} replaced` : '') +
        (keptExisting ? ` · ${keptExisting} kept existing` : '') +
        (skipped ? ` · ${skipped} skipped` : '')
      );
    } catch (e: any) {
      this.toast.error('Import failed: ' + e.message);
    } finally {
      this.importing.set(false);
      this.globalChoice = null;
    }
  }

  // ── Conflict resolution ───────────────────────────────────────

  private promptConflict(incoming: Literature, existing: Literature): Promise<LitConflictChoice> {
    if (this.globalChoice) return Promise.resolve(this.globalChoice);
    return new Promise(resolve => {
      this.currentConflict.set({ incoming, existing });
      this.showConflict.set(true);
      this.conflictResolve = resolve;
    });
  }

  onConflictResolved(e: { choice: LitConflictChoice; applyToAll: boolean }) {
    this.showConflict.set(false);
    if (e.applyToAll) this.globalChoice = e.choice;
    this.conflictResolve?.(e.choice);
  }

  // ── Sample sheet ─────────────────────────────────────────────

  downloadSample() {
    import('xlsx').then(XLSX => {
      const wb = XLSX.utils.book_new();

      const sample = [
        {
          literature_id: 'lit1',
          type: 'proverbs',
          topic_gh: 'Prov ne Ghomala',
          topic_fr: 'Proverbes en Ghomala',
          topic_en: 'Proverbs in Ghomala',
          title_gh: 'Ndém pə́ Ghɔmálá',
          title_fr: 'Proverbes Ghomala',
          title_en: 'Ghomala Proverbs',
          source_gh: 'Tradition orale',
          source_fr: 'Tradition orale',
          source_en: 'Oral tradition',
          text_gh:  "## Ndém a mɔ̀\n# Ghɔmálá' ŋwɔ' mghɛ pə́ ndém a mɔ̀...\n\n## Ndém a pə́\n# Ghɔmálá' ŋwɔ' mghɛ pə́ ndém a pə́...",
          text_fr:  "## Premier proverbe\n# Voici le texte du premier proverbe...\n\n## Deuxième proverbe\n# Voici le texte du deuxième proverbe...",
          text_en:  "## First proverb\n# Here is the text of the first proverb...\n\n## Second proverb\n# Here is the text of the second proverb...",
        },
      ];
      const ws = XLSX.utils.json_to_sheet(sample);
      ws['!cols'] = [
        {wch:14},{wch:12},{wch:20},{wch:20},{wch:20},
        {wch:24},{wch:24},{wch:24},{wch:16},{wch:16},{wch:16},
        {wch:45},{wch:45},{wch:45},
      ];
      XLSX.utils.book_append_sheet(wb, ws, 'Literature');
      XLSX.writeFile(wb, 'literature-sample.xlsx');
    });
  }
}
