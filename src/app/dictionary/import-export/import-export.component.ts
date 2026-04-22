import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { WordService } from '../../shared/services/word.service';
import { SheetsService } from '../../shared/services/sheets.service';
import { ToastService } from '../../shared/services/toast.service';
import { AuthService } from '../../shared/services/auth.service';
import { Word } from '../../shared/models';

@Component({
  selector: 'app-import-export',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="page-header">
      <div>
        <h1>Import / Export</h1>
        <p class="text-muted text-sm" style="margin-top:0.25rem">
          Bulk-manage dictionary data via JSON files or Google Sheets
        </p>
      </div>
      <a routerLink="/words" class="btn btn-secondary btn-sm">← Back to words</a>
    </div>

    <div class="page-content">

      <!-- ── TABS ──────────────────────────────────────────── -->
      <div class="tabs" style="margin-bottom:1.5rem">
        <div class="tab" [class.active]="tab==='json'"   (click)="tab='json'">
          📄 JSON File
        </div>
        <div class="tab" [class.active]="tab==='sheets'" (click)="tab='sheets'">
          📊 Google Sheets
        </div>
        <div class="tab" [class.active]="tab==='export'" (click)="tab='export'">
          ⬇ Export
        </div>
      </div>

      <!-- ── JSON IMPORT ───────────────────────────────────── -->
      @if (tab === 'json') {
        <div style="max-width:560px">
          <div class="card">
            <div class="form-section-title">⬆ Import Words from JSON</div>
            <p class="text-sm text-muted" style="margin-bottom:1.25rem">
              Upload a JSON array. Legacy field names
              (<code>autor</code>, <code>class</code>, <code>validated</code> 0/1,
              <code>audio_ghomala_url</code>) are remapped automatically.
              Comma-split for translations; pipe/semicolon-split for examples.
            </p>

            <div
              class="drop-zone"
              [class.drag-over]="dragOver()"
              (dragover)="$event.preventDefault(); dragOver.set(true)"
              (dragleave)="dragOver.set(false)"
              (drop)="onDrop($event)"
              (click)="fileInput.click()"
              role="button"
            >
              <div class="drop-zone-icon">
                @if (importFile()) { 📄 } @else { ⬆ }
              </div>
              <div class="drop-zone-text">
                @if (importFile()) {
                  <strong>{{ importFile()!.name }}</strong>
                  <div class="text-xs text-muted" style="margin-top:2px">
                    {{ formatSize(importFile()!.size) }}
                  </div>
                } @else {
                  Drop a <strong>.json</strong> file here or click to browse
                }
              </div>
            </div>
            <input type="file" accept=".json,application/json"
                   (change)="onFileSelect($event)" style="display:none" #fileInput>

            @if (preview().length) {
              <div style="margin-top:1rem;padding:0.875rem;background:var(--bg-elevated);
                          border:1px solid var(--border);border-radius:var(--radius)">
                <div class="text-sm">
                  <strong style="color:var(--amber)">{{ preview().length }}</strong>
                  words ready to import
                </div>
                @for (w of preview().slice(0, 3); track w.word_ghomala) {
                  <div class="text-xs text-muted" style="margin-top:3px">
                    · {{ w.word_ghomala }}
                    @if (w.words_french?.length) { — {{ w.words_french![0] }} }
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
                  Imported <strong>{{ importResult()!.inserted }}</strong> words.
                  @if (importResult()!.errors.length) {
                    <div class="text-xs" style="margin-top:4px">
                      {{ importResult()!.errors[0]?.message }}
                    </div>
                  }
                </div>
              </div>
            }

            <div class="flex gap-2" style="margin-top:1rem;flex-wrap:wrap">
              <button class="btn btn-primary"
                      (click)="doImport()"
                      [disabled]="!preview().length || importing()">
                @if (importing()) { <span class="loading-spinner"></span> }
                @else { ⬆ }
                Import {{ preview().length ? preview().length + ' words' : '' }}
              </button>
              @if (importFile()) {
                <button class="btn btn-ghost btn-sm" (click)="resetImport()">
                  Clear
                </button>
              }
            </div>
          </div>
        </div>
      }

      <!-- ── GOOGLE SHEETS IMPORT ──────────────────────────── -->
      @if (tab === 'sheets') {
        <div style="max-width:640px">
          <div class="card" style="margin-bottom:1.5rem">
            <div class="form-section-title">📊 Import from Google Sheets</div>

            <div class="alert alert-warning" style="margin-bottom:1.25rem">
              <span>ℹ</span>
              <div class="text-sm">
                The sheet must be published as CSV:
                <strong>File → Share → Publish to web → CSV → Publish</strong>.
                Copy the URL and paste it below.
              </div>
            </div>

            <!-- Words sheet -->
            <div class="form-group" style="margin-bottom:1rem">
              <label>Words Sheet URL</label>
              <input [(ngModel)]="wordsSheetUrl"
                     placeholder="https://docs.google.com/spreadsheets/d/.../pub?...&output=csv"
                     style="font-size:0.8rem;font-family:var(--font-mono)">
              <div class="form-hint">
                Column names are matched case-insensitively.
                <code>autor</code>, <code>class</code>, <code>validated</code> are remapped automatically.
              </div>
            </div>

            <button class="btn btn-secondary" (click)="fetchWordsSheet()"
                    [disabled]="!wordsSheetUrl || sheetsLoading()">
              @if (sheetsLoading()) { <span class="loading-spinner"></span> }
              @else { ↓ }
              Fetch & Preview
            </button>

            @if (sheetsError()) {
              <div class="alert alert-error" style="margin-top:1rem">{{ sheetsError() }}</div>
            }

            @if (sheetsPreview().length) {
              <div style="margin-top:1rem;padding:0.875rem;background:var(--bg-elevated);
                          border:1px solid var(--border);border-radius:var(--radius)">
                <div class="text-sm">
                  <strong style="color:var(--amber)">{{ sheetsPreview().length }}</strong>
                  words fetched from sheet
                </div>
                @for (w of sheetsPreview().slice(0, 4); track w.word_ghomala) {
                  <div class="text-xs text-muted" style="margin-top:3px">
                    · {{ w.word_ghomala }}
                    @if (w.words_french?.length) { — {{ w.words_french![0] }} }
                    @if (w.class_gram?.length) {
                      <span class="badge badge-info" style="margin-left:4px">
                        {{ w.class_gram![0] }}
                      </span>
                    }
                  </div>
                }
                @if (sheetsPreview().length > 4) {
                  <div class="text-xs text-muted">… and {{ sheetsPreview().length - 4 }} more</div>
                }
              </div>

              @if (sheetsImportResult()) {
                <div class="alert" style="margin-top:1rem"
                     [class]="sheetsImportResult()!.errors.length ? 'alert-warning' : 'alert-success'">
                  <span>{{ sheetsImportResult()!.errors.length ? '⚠' : '✓' }}</span>
                  <div>
                    Imported <strong>{{ sheetsImportResult()!.inserted }}</strong> words from sheet.
                    @if (sheetsImportResult()!.errors.length) {
                      <div class="text-xs" style="margin-top:4px">
                        {{ sheetsImportResult()!.errors[0]?.message }}
                      </div>
                    }
                  </div>
                </div>
              }

              <div class="flex gap-2" style="margin-top:1rem">
                <button class="btn btn-primary" (click)="importFromSheets()"
                        [disabled]="sheetsImporting()">
                  @if (sheetsImporting()) { <span class="loading-spinner"></span> }
                  @else { ⬆ }
                  Import {{ sheetsPreview().length }} words to DB
                </button>
                <button class="btn btn-ghost btn-sm" (click)="sheetsPreview.set([])">
                  Clear
                </button>
              </div>
            }
          </div>

          <!-- Column mapping reference -->
          <div class="card">
            <div class="card-title">Expected column names</div>
            <div class="table-container">
              <table>
                <thead><tr><th>Sheet column</th><th>Field</th><th>Split by</th></tr></thead>
                <tbody>
                  @for (m of columnMap; track m.col) {
                    <tr>
                      <td><code style="font-size:0.75rem">{{ m.col }}</code></td>
                      <td class="text-sm text-muted">{{ m.field }}</td>
                      <td class="text-xs text-muted">{{ m.split }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        </div>
      }

      <!-- ── EXPORT ─────────────────────────────────────────── -->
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
                    (click)="doExport()"
                    [disabled]="exporting()">
              @if (exporting()) { <span class="loading-spinner"></span> }
              @else { ⬇ }
              Download JSON
            </button>
          </div>
        </div>
      }
    </div>
  `
})
export class ImportExportComponent {

  tab: 'json' | 'sheets' | 'export' = 'json';

  // JSON import state
  dragOver     = signal(false);
  importFile   = signal<File | null>(null);
  preview      = signal<Partial<Word>[]>([]);
  parseError   = signal('');
  importResult = signal<{ inserted: number; errors: any[] } | null>(null);
  importing    = signal(false);

  // Sheets import state
  wordsSheetUrl    = '';
  sheetsLoading    = signal(false);
  sheetsError      = signal('');
  sheetsPreview    = signal<Partial<Word>[]>([]);
  sheetsImporting  = signal(false);
  sheetsImportResult = signal<{ inserted: number; errors: any[] } | null>(null);

  // Export state
  exportFilter   = '';
  exportFilename = 'words-export.json';
  exporting      = signal(false);

  readonly columnMap = [
    { col: 'word_ghomala',          field: 'word_ghomala',          split: '—' },
    { col: 'id_ghom',               field: 'id_ghom',               split: '—' },
    { col: 'plural_ghomala',        field: 'plural_ghomala',        split: '—' },
    { col: 'synonyms',              field: 'synonyms',              split: 'comma' },
    { col: 'antonyms',              field: 'antonyms',              split: 'comma' },
    { col: 'others_form_ghomala',   field: 'others_form_ghomala',   split: 'comma' },
    { col: 'words_french',          field: 'words_french',          split: 'comma' },
    { col: 'words_english',         field: 'words_english',         split: 'comma' },
    { col: 'examples_ghomala',      field: 'examples_ghomala',      split: '| then . ? !' },
    { col: 'examples_french',       field: 'examples_french',       split: '| then . ? !' },
    { col: 'examples_english',      field: 'examples_english',      split: '| then . ? !' },
    { col: 'class  (or class_gram)',field: 'class_gram',            split: 'comma' },
    { col: 'autor  (or author)',    field: 'author',                split: '—' },
    { col: 'validated  (0 or 1)',   field: 'validated_bool',        split: '—' },
    { col: 'tone_pattern_ghomala',  field: 'tone_pattern_ghomala',  split: '—' },
    { col: 'audio_ghomala_url',     field: 'audio_ghomala',         split: '—' },
    { col: 'image_url',             field: 'image_url',             split: '—' },
  ];

  constructor(
    private wordSvc:  WordService,
    private sheetsSvc: SheetsService,
    private toast:    ToastService,
    public  auth:     AuthService,
  ) {}

  // ── JSON import ──────────────────────────────────────────────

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
      this.parseError.set('Please select a .json file');
      return;
    }
    this.importFile.set(file);
    this.parseError.set('');
    this.importResult.set(null);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const raw  = JSON.parse(e.target?.result as string);
        const rows: any[] = Array.isArray(raw) ? raw : [raw];
        if (!rows.length) { this.parseError.set('File contains no words'); return; }
        const words = rows.map(r => this.sheetsSvc.mapWordRow(r));
        const invalid = words.filter(w => !w.word_ghomala);
        if (invalid.length) {
          this.parseError.set(
            `${invalid.length} record(s) missing "word_ghomala" — check your JSON`
          );
        }
        this.preview.set(words);
      } catch {
        this.parseError.set('Invalid JSON — could not parse file');
        this.preview.set([]);
      }
    };
    reader.readAsText(file);
  }

  resetImport() {
    this.importFile.set(null);
    this.preview.set([]);
    this.parseError.set('');
    this.importResult.set(null);
  }

  async doImport() {
    if (!this.preview().length) return;
    this.importing.set(true);
    try {
      const result = await this.wordSvc.importWords(this.preview());
      this.importResult.set(result);
      if (result.errors.length === 0) {
        this.toast.success(`Imported ${result.inserted} words successfully`);
        this.resetImport();
      } else {
        this.toast.warning(`Imported ${result.inserted} words with ${result.errors.length} error(s)`);
      }
    } catch (e: any) {
      this.toast.error('Import failed: ' + e.message);
    } finally {
      this.importing.set(false);
    }
  }

  // ── Google Sheets import ─────────────────────────────────────

  async fetchWordsSheet() {
    if (!this.wordsSheetUrl.trim()) return;
    this.sheetsLoading.set(true);
    this.sheetsError.set('');
    this.sheetsPreview.set([]);
    this.sheetsImportResult.set(null);
    try {
      const words = await this.sheetsSvc.fetchWords(this.wordsSheetUrl.trim());
      if (!words.length) {
        this.sheetsError.set('No words found. Check the URL and that the sheet is published.');
        return;
      }
      this.sheetsPreview.set(words);
      this.toast.success(`Fetched ${words.length} words from sheet`);
    } catch (e: any) {
      this.sheetsError.set(
        e.message.includes('Failed to fetch')
          ? 'Could not reach the sheet. Make sure it is published to the web (CSV format) and the URL is correct.'
          : e.message
      );
    } finally {
      this.sheetsLoading.set(false);
    }
  }

  async importFromSheets() {
    if (!this.sheetsPreview().length) return;
    this.sheetsImporting.set(true);
    try {
      const result = await this.wordSvc.importWords(this.sheetsPreview());
      this.sheetsImportResult.set(result);
      if (result.errors.length === 0) {
        this.toast.success(`Imported ${result.inserted} words from sheet`);
        this.sheetsPreview.set([]);
      } else {
        this.toast.warning(`Imported ${result.inserted} words with ${result.errors.length} error(s)`);
      }
    } catch (e: any) {
      this.toast.error('Import failed: ' + e.message);
    } finally {
      this.sheetsImporting.set(false);
    }
  }

  // ── Export ───────────────────────────────────────────────────

  async doExport() {
    this.exporting.set(true);
    try {
      const filters = this.exportFilter !== ''
        ? { validated: this.exportFilter === 'true' }
        : undefined;
      const words = await this.wordSvc.exportWords(filters);
      this.wordSvc.downloadJson(words, this.exportFilename || 'words-export.json');
      this.toast.success(`Exported ${words.length} words`);
    } catch (e: any) {
      this.toast.error('Export failed: ' + e.message);
    } finally {
      this.exporting.set(false);
    }
  }

  formatSize(bytes: number): string {
    if (bytes < 1024)        return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }
}
