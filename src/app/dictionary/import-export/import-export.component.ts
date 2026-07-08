import { Component, signal, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { WordService } from '../../shared/services/word.service';
import { SheetsService } from '../../shared/services/sheets.service';
import { ToastService } from '../../shared/services/toast.service';
import { AuthService } from '../../shared/services/auth.service';
import { SupabaseService } from '../../shared/services/supabase.service';
import {
  ImportConflictModalComponent,
  ImportConflict,
  ConflictChoice,
} from '../../shared/components/import-conflict-modal.component';
import { RichWordInput } from '../../shared/services/word-expander';
import { Word } from '../../shared/models';

interface DupGroup {
  id_ghom: string;
  words: Word[];
  resolved: boolean;
}

@Component({
  selector: 'app-import-export',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, ImportConflictModalComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>Import / Export</h1>
        <p class="text-muted text-sm" style="margin-top:.25rem">
          Bulk-manage dictionary data
        </p>
      </div>
      <a routerLink="/words" class="btn btn-secondary btn-sm">← Back to words</a>
    </div>

    <div class="page-content">

      <!-- Tabs -->
      <div class="tabs" style="margin-bottom:1.5rem">
        <div class="tab" [class.active]="tab==='json'"   (click)="tab='json'">📄 JSON</div>
        <div class="tab" [class.active]="tab==='sheets'" (click)="tab='sheets'">📊 Sheets</div>
        <div class="tab" [class.active]="tab==='export'" (click)="tab='export'">⬇ Export</div>
        <div class="tab" [class.active]="tab==='dedup'"
             (click)="tab='dedup'; loadDups()">
          🧹 Deduplicate
          @if (dupCount() > 0) {
            <span class="badge badge-warning" style="margin-left:4px">{{ dupCount() }}</span>
          }
        </div>
      </div>

      <!-- ── JSON IMPORT ──────────────────────────────────────── -->
      @if (tab === 'json') {
        <div style="max-width:560px">
          <div class="card">
            <div class="form-section-title">⬆ Import Words from JSON</div>
            <p class="text-sm text-muted" style="margin-bottom:1.25rem">
              Legacy fields (<code>autor</code>, <code>class</code>,
              <code>validated</code> 0/1, <code>audio_ghomala_url</code>)
              are remapped. <code>id_ghom</code> is generated if missing.
              Duplicates show a choice dialog.
            </p>

            <div class="drop-zone" [class.drag-over]="dragOver()"
                 (dragover)="$event.preventDefault(); dragOver.set(true)"
                 (dragleave)="dragOver.set(false)"
                 (drop)="onDrop($event)" (click)="fileInput.click()" role="button">
              <div class="drop-zone-icon">@if (importFile()) { 📄 } @else { ⬆ }</div>
              <div class="drop-zone-text">
                @if (importFile()) {
                  <strong>{{ importFile()!.name }}</strong>
                  <div class="text-xs text-muted" style="margin-top:2px">
                    {{ formatSize(importFile()!.size) }}
                  </div>
                } @else {
                  Drop a <strong>.json</strong> file or click to browse
                }
              </div>
            </div>
            <input type="file" accept=".json,application/json"
                   (change)="onFileSelect($event)" style="display:none" #fileInput>

            @if (preview().length) {
              <div style="margin-top:1rem;padding:.875rem;background:var(--bg-elevated);
                          border:1px solid var(--border);border-radius:var(--radius)">
                <div class="text-sm">
                  <strong style="color:var(--amber)">{{ preview().length }}</strong> words ready
                </div>
                @for (w of preview().slice(0,3); track w.ghomala) {
                  <div class="text-xs text-muted" style="margin-top:3px">
                    · {{ w.ghomala }}
                    @if (w.french?.length) { — {{ w.french![0] }} }
                  </div>
                }
                @if (preview().length > 3) {
                  <div class="text-xs text-muted">… and {{ preview().length - 3 }} more</div>
                }
              </div>
            }

            @if (parseError()) {
              <div class="alert alert-error" style="margin-top:1rem">{{ parseError() }}</div>
            }

            @if (importResult()) {
              <div class="alert" style="margin-top:1rem"
                   [class]="importResult()!.errors.length ? 'alert-warning' : 'alert-success'">
                <span>{{ importResult()!.errors.length ? '⚠' : '✓' }}</span>
                <div>
                  Inserted <strong>{{ importResult()!.inserted }}</strong>
                  @if (importResult()!.replaced) {
                    · replaced <strong>{{ importResult()!.replaced }}</strong>
                  }
                  @if (importResult()!.merged) {
                    · merged <strong>{{ importResult()!.merged }}</strong>
                  }
                  @if (importResult()!.skipped) {
                    · skipped <strong>{{ importResult()!.skipped }}</strong>
                  }
                  @if (importResult()!.errors.length) {
                    <div class="text-xs" style="margin-top:4px;color:var(--danger)">
                      {{ importResult()!.errors[0]?.message }}
                    </div>
                  }
                </div>
              </div>
            }

            <!-- Progress during import -->
            @if (importing()) {
              <div style="margin-top:1rem">
                <div style="display:flex;justify-content:space-between;
                            font-size:.8rem;color:var(--text-muted);margin-bottom:4px">
                  <span>Importing… {{ importProgress() }} / {{ preview().length }}</span>
                  <span>{{ importProgressPct() }}%</span>
                </div>
                <div style="height:6px;background:var(--bg-elevated);
                            border-radius:3px;overflow:hidden">
                  <div style="height:100%;background:var(--amber);transition:width .3s"
                       [style.width]="importProgressPct() + '%'"></div>
                </div>
              </div>
            }

            <div class="flex gap-2" style="margin-top:1rem;flex-wrap:wrap">
              <button class="btn btn-primary" (click)="doImport()"
                      [disabled]="!preview().length || importing()">
                @if (importing()) { <span class="loading-spinner"></span> } @else { ⬆ }
                Import {{ preview().length ? preview().length + ' words' : '' }}
              </button>
              @if (importFile()) {
                <button class="btn btn-ghost btn-sm" (click)="resetImport()">Clear</button>
              }
            </div>
          </div>
        </div>
      }

      <!-- ── SHEETS ───────────────────────────────────────────── -->
      @if (tab === 'sheets') {
        <div style="max-width:640px">
          <div class="card">
            <div class="form-section-title">📊 Import from Google Sheets</div>
            <div class="alert alert-warning" style="margin-bottom:1.25rem">
              <span>ℹ</span>
              <div class="text-sm">
                <strong>File → Share → Publish to web → CSV → Publish</strong>
              </div>
            </div>
            <div class="form-group" style="margin-bottom:1rem">
              <label>Words Sheet URL</label>
              <input [(ngModel)]="wordsSheetUrl"
                     placeholder="https://docs.google.com/spreadsheets/d/.../pub?...&output=csv"
                     style="font-size:.8rem;font-family:var(--font-mono)">
            </div>
            <button class="btn btn-secondary" (click)="fetchWordsSheet()"
                    [disabled]="!wordsSheetUrl || sheetsLoading()">
              @if (sheetsLoading()) { <span class="loading-spinner"></span> } @else { ↓ }
              Fetch &amp; Preview
            </button>

            @if (sheetsError()) {
              <div class="alert alert-error" style="margin-top:1rem">{{ sheetsError() }}</div>
            }

            @if (sheetsPreview().length) {
              <div style="margin-top:1rem;padding:.875rem;background:var(--bg-elevated);
                          border:1px solid var(--border);border-radius:var(--radius)">
                <div class="text-sm">
                  <strong style="color:var(--amber)">{{ sheetsPreview().length }}</strong>
                  words fetched
                </div>
                @for (w of sheetsPreview().slice(0,4); track w.ghomala) {
                  <div class="text-xs text-muted" style="margin-top:3px">
                    · {{ w.ghomala }}
                    @if (w.french?.length) { — {{ w.french![0] }} }
                  </div>
                }
              </div>

              @if (sheetsImportResult()) {
                <div class="alert" style="margin-top:1rem"
                     [class]="sheetsImportResult()!.errors.length?'alert-warning':'alert-success'">
                  <span>{{ sheetsImportResult()!.errors.length ? '⚠' : '✓' }}</span>
                  <div>
                    Inserted <strong>{{ sheetsImportResult()!.inserted }}</strong>
                    @if (sheetsImportResult()!.merged) {
                      · merged <strong>{{ sheetsImportResult()!.merged }}</strong>
                    }
                    @if (sheetsImportResult()!.skipped) {
                      · skipped <strong>{{ sheetsImportResult()!.skipped }}</strong>
                    }
                  </div>
                </div>
              }

              <div class="flex gap-2" style="margin-top:1rem">
                <button class="btn btn-primary" (click)="importFromSheets()"
                        [disabled]="sheetsImporting()">
                  @if (sheetsImporting()) { <span class="loading-spinner"></span> } @else { ⬆ }
                  Import {{ sheetsPreview().length }} words
                </button>
                <button class="btn btn-ghost btn-sm" (click)="sheetsPreview.set([])">Clear</button>
              </div>
            }
          </div>
        </div>
      }

      <!-- ── EXPORT ───────────────────────────────────────────── -->
      @if (tab === 'export') {
        <div style="max-width:480px">
          <div class="card">
            <div class="form-section-title">⬇ Export Words to JSON</div>
            <div class="form-group" style="margin-bottom:1rem">
              <label>Filter by Status</label>
              <select [(ngModel)]="exportFilter">
                <option value="">All words</option>
                <option value="true">Validated only</option>
                <option value="false">Pending only</option>
              </select>
            </div>
            <div class="form-group" style="margin-bottom:1.5rem">
              <label>Filename</label>
              <input [(ngModel)]="exportFilename" placeholder="words-export.json">
            </div>
            <button class="btn btn-primary"
                    style="width:100%;justify-content:center"
                    (click)="doExport()" [disabled]="exporting()">
              @if (exporting()) { <span class="loading-spinner"></span> } @else { ⬇ }
              Download JSON
            </button>
          </div>
        </div>
      }

      <!-- ── DEDUPLICATE ──────────────────────────────────────── -->
      @if (tab === 'dedup') {
        <div style="max-width:760px">
          <div class="card" style="margin-bottom:1rem">
            <div class="form-section-title">🧹 Duplicate id_ghom Cleaner</div>
            <p class="text-sm text-muted" style="margin-bottom:.875rem">
              Words sharing the same <code>id_ghom</code>.
              For each group, choose what to keep.
            </p>
            <button class="btn btn-secondary btn-sm" (click)="loadDups()"
                    [disabled]="dupsLoading()">
              @if (dupsLoading()) { <span class="loading-spinner"></span> }
              ⟳ Refresh
            </button>
          </div>

          @if (dupsLoading()) {
            <div style="padding:2rem;text-align:center">
              <span class="loading-spinner"></span>
            </div>
          } @else if (!dupGroups().length) {
            <div class="card" style="text-align:center;padding:2rem;color:var(--success)">
              ✓ No duplicate id_ghom values found
            </div>
          } @else {
            @for (grp of dupGroups(); track grp.id_ghom) {
              @if (!grp.resolved) {
                <div class="card"
                     style="margin-bottom:1rem;border-left:3px solid var(--warning)">
                  <div style="display:flex;align-items:center;justify-content:space-between;
                              margin-bottom:.75rem">
                    <div>
                      <code style="font-size:.78rem;color:var(--amber)">{{ grp.id_ghom }}</code>
                      <span class="text-xs text-muted" style="margin-left:.5rem">
                        {{ grp.words.length }} duplicates
                      </span>
                    </div>
                  </div>

                  @for (w of grp.words; track w.id) {
                    <div style="display:flex;align-items:flex-start;gap:.75rem;
                                padding:.625rem .75rem;margin-bottom:4px;
                                background:var(--bg-elevated);border-radius:var(--radius)">
                      <div style="flex:1;min-width:0">
                        <div style="font-family:var(--font-display);font-weight:600;
                                    font-size:.9rem">
                          {{ w.ghomala }}
                        </div>
                        <div class="text-xs text-muted">
                          @if (w.french?.length) { FR: {{ w.french!.join(', ') }} }
                          @if (w.audio_ghomala) { · 🔊 }
                          @if (w.validated_bool) { · ✓ }
                        </div>
                      </div>
                      <div class="flex gap-2">
                        <button class="btn btn-primary btn-sm" (click)="keepOnly(grp, w)">
                          Keep this
                        </button>
                        <button class="btn btn-ghost btn-sm"
                                style="color:var(--danger)" (click)="deleteWord(grp, w)">
                          Delete
                        </button>
                      </div>
                    </div>
                  }

                  <div class="flex gap-2" style="margin-top:.75rem">
                    <button class="btn btn-secondary btn-sm" (click)="mergeGroup(grp)">
                      ⊕ Merge all into first
                    </button>
                    <button class="btn btn-ghost btn-sm"
                            style="color:var(--danger)" (click)="deleteGroup(grp)">
                      ✕ Delete all
                    </button>
                  </div>
                </div>
              }
            }
            @if (allResolved()) {
              <div class="card"
                   style="text-align:center;padding:2rem;color:var(--success)">
                ✓ All duplicates resolved
              </div>
            }
          }
        </div>
      }
    </div>

    <!-- Conflict dialog -->
    <app-import-conflict-modal
      [visible]="showConflict()"
      [conflict]="currentConflict()"
      (resolved)="onConflictResolved($event)" />
  `
})
export class ImportExportComponent {

  tab: 'json' | 'sheets' | 'export' | 'dedup' = 'json';

  // JSON import
  dragOver       = signal(false);
  importFile     = signal<File | null>(null);
  preview        = signal<RichWordInput[]>([]);
  parseError     = signal('');
  importResult   = signal<{
    inserted: number; replaced: number; merged: number; skipped: number; errors: any[];
  } | null>(null);
  importing      = signal(false);
  importProgress = signal(0);
  importProgressPct = () =>
    this.preview().length
      ? Math.round((this.importProgress() / this.preview().length) * 100)
      : 0;

  // Conflict dialog
  showConflict    = signal(false);
  currentConflict = signal<ImportConflict | null>(null);
  private conflictResolve!: (c: ConflictChoice) => void;
  private globalChoice: ConflictChoice | null = null;

  // Sheets
  wordsSheetUrl      = '';
  sheetsLoading      = signal(false);
  sheetsError        = signal('');
  sheetsPreview      = signal<RichWordInput[]>([]);
  sheetsImporting    = signal(false);
  sheetsImportResult = signal<{
    inserted: number; replaced: number; merged: number; skipped: number; errors: any[];
  } | null>(null);

  // Export
  exportFilter   = '';
  exportFilename = 'words-export.json';
  exporting      = signal(false);

  // Dedup
  dupGroups   = signal<DupGroup[]>([]);
  dupsLoading = signal(false);
  dupCount    = signal(0);

  constructor(
    private wordSvc:   WordService,
    private sheetsSvc: SheetsService,
    private toast:     ToastService,
    public  auth:      AuthService,
    private supa:      SupabaseService,
    private zone:      NgZone,
  ) {}

  // ── Conflict modal ────────────────────────────────────────────

  private promptConflict(inc: Partial<Word>, ex: Word): Promise<ConflictChoice> {
    if (this.globalChoice) return Promise.resolve(this.globalChoice);
    return new Promise(resolve => {
      this.currentConflict.set({ incoming: inc, existing: ex });
      this.showConflict.set(true);
      this.conflictResolve = resolve;
    });
  }

  onConflictResolved(e: { choice: ConflictChoice; applyToAll: boolean }) {
    this.showConflict.set(false);
    if (e.applyToAll) this.globalChoice = e.choice;
    this.conflictResolve?.(e.choice);
  }

  // ── JSON import ───────────────────────────────────────────────

  onDrop(e: DragEvent) {
    e.preventDefault();
    this.dragOver.set(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) this.parseFile(file);
  }

  onFileSelect(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (file) this.parseFile(file);
    (e.target as HTMLInputElement).value = '';
  }

  parseFile(file: File) {
    if (!file.name.toLowerCase().endsWith('.json')) {
      this.parseError.set('Please select a .json file'); return;
    }
    this.importFile.set(file);
    this.parseError.set('');
    this.importResult.set(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const raw  = JSON.parse(ev.target?.result as string);
        const rows = Array.isArray(raw) ? raw : [raw];
        if (!rows.length) { this.parseError.set('File is empty'); return; }
        const words = rows.map(r => this.sheetsSvc.mapWordRow(r))
          .filter(w => !!w.ghomala);
        if (!words.length) {
          this.parseError.set('No records with a "word" or "ghomala" field found');
          return;
        }
        this.preview.set(words);
      } catch { this.parseError.set('Invalid JSON'); }
    };
    reader.readAsText(file);
  }

  resetImport() {
    this.importFile.set(null);
    this.preview.set([]);
    this.parseError.set('');
    this.importResult.set(null);
    this.importProgress.set(0);
    this.globalChoice = null;
  }

  async doImport() {
    if (!this.preview().length) return;
    this.importing.set(true);
    this.importProgress.set(0);
    this.globalChoice = null;
    let idx = 0;
    try {
      const result = await this.wordSvc.importWords(
        this.preview(),
        async (inc, ex) => {
          const choice = await this.promptConflict(inc, ex);
          return choice;
        },
        (done) => { this.importProgress.set(done); },
      );
      this.importResult.set(result);
      const { inserted, replaced, merged, skipped, errors } = result;
      const msg =
        `${inserted} inserted` +
        (replaced ? ` · ${replaced} replaced` : '') +
        (merged   ? ` · ${merged} merged`   : '') +
        (skipped  ? ` · ${skipped} skipped` : '');
      if (!errors.length) {
        this.toast.success(msg);
        this.resetImport();
      } else {
        this.toast.warning(msg + ` · ${errors.length} error(s)`);
      }
    } catch (e: any) {
      this.toast.error('Import failed: ' + e.message);
    } finally {
      this.importing.set(false);
      this.globalChoice = null;
    }
  }

  // ── Sheets ────────────────────────────────────────────────────

  async fetchWordsSheet() {
    if (!this.wordsSheetUrl.trim()) return;
    this.sheetsLoading.set(true);
    this.sheetsError.set('');
    this.sheetsPreview.set([]);
    this.sheetsImportResult.set(null);
    try {
      const inputs = await this.sheetsSvc.fetchWords(this.wordsSheetUrl.trim());
      if (!inputs.length) {
        this.sheetsError.set('No words found — check the URL.');
        return;
      }
      this.sheetsPreview.set(inputs);
      this.toast.success(`Fetched ${inputs.length} words`);
    } catch (e: any) {
      this.sheetsError.set(e.message.includes('Failed to fetch')
        ? 'Could not reach the sheet. Make sure it is published as CSV.'
        : e.message);
    } finally { this.sheetsLoading.set(false); }
  }

  async importFromSheets() {
    if (!this.sheetsPreview().length) return;
    this.sheetsImporting.set(true);
    this.globalChoice = null;
    try {
      const result = await this.wordSvc.importWords(
        this.sheetsPreview(),
        (inc, ex) => this.promptConflict(inc, ex),
      );
      this.sheetsImportResult.set(result);
      this.toast.success(
        `${result.inserted} inserted · ${result.merged} merged · ${result.skipped} skipped`
      );
    } catch (e: any) {
      this.toast.error('Import failed: ' + e.message);
    } finally {
      this.sheetsImporting.set(false);
      this.globalChoice = null;
    }
  }

  // ── Export ────────────────────────────────────────────────────

  async doExport() {
    this.exporting.set(true);
    try {
      const filters = this.exportFilter !== ''
        ? { validated: this.exportFilter === 'true' } : undefined;
      const words = await this.wordSvc.exportWords(filters);
      this.wordSvc.downloadJson(words, this.exportFilename || 'words-export.json');
      this.toast.success(`Exported ${words.length} words`);
    } catch (e: any) {
      this.toast.error('Export failed: ' + e.message);
    } finally { this.exporting.set(false); }
  }

  // ── Dedup ─────────────────────────────────────────────────────

  async loadDups() {
    if (this.tab !== 'dedup') return;
    this.dupsLoading.set(true);
    try {
      const { data } = await this.zone.runOutsideAngular(() =>
        this.supa.client
          .from('words')
          .select('id, id_ghom, ghomala, french, audio_ghomala, validated_bool')
          .not('id_ghom', 'is', null)
          .order('id_ghom')
      );

      const map = new Map<string, Word[]>();
      for (const w of (data ?? [])) {
        const k = w.id_ghom;
        if (!map.has(k)) map.set(k, []);
        map.get(k)!.push(w as Word);
      }
      const groups: DupGroup[] = [];
      for (const [id_ghom, words] of map) {
        if (words.length > 1) groups.push({ id_ghom, words, resolved: false });
      }
      this.dupGroups.set(groups);
      this.dupCount.set(groups.length);
    } catch (e: any) {
      this.toast.error('Could not load duplicates: ' + e.message);
    } finally { this.dupsLoading.set(false); }
  }

  async keepOnly(grp: DupGroup, keep: Word) {
    try {
      for (const w of grp.words.filter(x => x.id !== keep.id)) {
        await this.zone.runOutsideAngular(() =>
          this.supa.client.from('words').delete().eq('id', w.id)
        );
      }
      grp.resolved = true;
      this.dupGroups.update(g => [...g]);
      this.dupCount.update(n => n - 1);
      this.toast.success(`Kept "${keep.ghomala}"`);
    } catch (e: any) { this.toast.error(e.message); }
  }

  async deleteWord(grp: DupGroup, word: Word) {
    try {
      await this.zone.runOutsideAngular(() =>
        this.supa.client.from('words').delete().eq('id', word.id)
      );
      grp.words = grp.words.filter(w => w.id !== word.id);
      if (grp.words.length <= 1) {
        grp.resolved = true;
        this.dupCount.update(n => n - 1);
      }
      this.dupGroups.update(g => [...g]);
      this.toast.success(`Deleted "${word.ghomala}"`);
    } catch (e: any) { this.toast.error(e.message); }
  }

  async mergeGroup(grp: DupGroup) {
    const [first, ...rest] = grp.words;
    const uniq = (a: string[], b: string[]) =>
      Array.from(new Set([...(a ?? []), ...(b ?? [])])).filter(Boolean);
    try {
      const m = rest.reduce((acc, w) => ({
        french:        uniq(acc.french        ?? [], w.french        ?? []),
        english:       uniq(acc.english       ?? [], w.english       ?? []),
        class_gram:    uniq(acc.class_gram    ?? [], w.class_gram    ?? []),
        audio_ghomala: acc.audio_ghomala || w.audio_ghomala,
      }), {
        french:        first.french        ?? [],
        english:       first.english       ?? [],
        class_gram:    first.class_gram    ?? [],
        audio_ghomala: first.audio_ghomala,
      } as any);

      await this.zone.runOutsideAngular(() =>
        this.supa.client.from('words').update(m).eq('id', first.id)
      );
      for (const w of rest) {
        await this.zone.runOutsideAngular(() =>
          this.supa.client.from('words').delete().eq('id', w.id)
        );
      }
      grp.resolved = true;
      this.dupGroups.update(g => [...g]);
      this.dupCount.update(n => n - 1);
      this.toast.success(`Merged ${grp.words.length} entries into "${first.ghomala}"`);
    } catch (e: any) { this.toast.error(e.message); }
  }

  async deleteGroup(grp: DupGroup) {
    try {
      for (const w of grp.words) {
        await this.zone.runOutsideAngular(() =>
          this.supa.client.from('words').delete().eq('id', w.id)
        );
      }
      grp.resolved = true;
      this.dupGroups.update(g => [...g]);
      this.dupCount.update(n => n - 1);
      this.toast.success(`Deleted all ${grp.words.length} entries`);
    } catch (e: any) { this.toast.error(e.message); }
  }

  allResolved(): boolean {
    const gs = this.dupGroups();
    return gs.length > 0 && gs.every(g => !!g.resolved);
  }

  formatSize(bytes: number): string {
    if (bytes < 1024)        return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }
}
