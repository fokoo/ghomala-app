import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ChapterService } from '../../shared/services/chapter.service';
import { ExcelService } from '../../shared/services/excel.service';
import { SheetsService } from '../../shared/services/sheets.service';
import { AuthService } from '../../shared/services/auth.service';
import { ToastService } from '../../shared/services/toast.service';
import { ConfirmModalComponent } from '../../shared/components/confirm-modal.component';
import { Chapter } from '../../shared/models';

@Component({
  selector: 'app-lesson-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, ConfirmModalComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>Chapters &amp; Lessons</h1>
        <p class="text-muted text-sm" style="margin-top:0.25rem">
          {{ totalLessons() }} lessons in {{ chapters().length }} chapters
        </p>
      </div>
      <div class="flex gap-2" style="flex-wrap:wrap">
        @if (auth.isEditor()) {
          <button class="btn btn-secondary btn-sm"
                  (click)="exportXlsx()"
                  [disabled]="exporting() || !chapters().length">
            @if (exporting()) { <span class="loading-spinner"></span> } @else { ⬇ }
            Excel
          </button>

          <input type="file" accept=".json,.js,.txt"
                 (change)="onImportAll($event)"
                 style="display:none" #importAllInput>
          <button class="btn btn-secondary btn-sm"
                  (click)="importAllInput.click()"
                  [disabled]="importing()"
                  title="Import all chapters from a JSON / JS file">
            @if (importing()) { <span class="loading-spinner"></span> } @else { ⬆ }
            Import JSON
          </button>

          <button class="btn btn-secondary btn-sm"
                  (click)="showSheetsInput.set(!showSheetsInput())"
                  title="Import chapters from a published Google Sheet">
            📊 Import Sheet
          </button>

          <input type="file" accept=".xlsx,.xls"
                 (change)="onImportExcel($event)"
                 style="display:none" #importExcelInput>
          <button class="btn btn-secondary btn-sm"
                  (click)="importExcelInput.click()"
                  [disabled]="importing()"
                  title="Import chapters from an Excel file">
            @if (importing()) { <span class="loading-spinner"></span> } @else { ⬆ }
            Import Excel
          </button>

          <a routerLink="/lessons/new" class="btn btn-primary btn-sm">＋ New Chapter</a>
        }
      </div>
    </div>

    @if (showSheetsInput()) {
      <div class="card" style="margin:0 0 1.25rem">
        <div class="form-section-title">📊 Import Chapters from Google Sheets</div>
        <p class="text-sm text-muted" style="margin-bottom:.75rem">
          Publish your sheet as CSV (File → Share → Publish to web →
          Comma-separated values), then paste the URL below.
          <a href="javascript:void(0)" style="color:var(--amber)" (click)="downloadSample()">
            ⬇ Download sample sheet
          </a> to see the required column format.
        </p>
        <div style="display:flex;gap:.75rem;flex-wrap:wrap;align-items:flex-end">
          <div class="form-group" style="flex:1;min-width:260px;margin:0">
            <label>Published CSV URL</label>
            <input [(ngModel)]="sheetsUrl"
                   placeholder="https://docs.google.com/spreadsheets/d/.../pub?...&output=csv"
                   style="font-size:.8rem;font-family:var(--font-mono)">
          </div>
          <button class="btn btn-primary" (click)="importFromSheet()"
                  [disabled]="!sheetsUrl.trim() || sheetsLoading() || importing()">
            @if (sheetsLoading() || importing()) { <span class="loading-spinner"></span> }
            @else { ↓ }
            Fetch &amp; Import
          </button>
          <button class="btn btn-secondary btn-sm" (click)="downloadSample()">
            ⬇ Sample sheet
          </button>
        </div>
        @if (sheetsError()) {
          <div class="alert alert-error" style="margin-top:.75rem">{{ sheetsError() }}</div>
        }
      </div>
    }

    <div class="page-content">
      @if (loading()) {
        <div class="loading-overlay"><div class="loading-spinner"></div> Loading…</div>
      } @else if (!chapters().length) {
        <div class="card" style="text-align:center;padding:4rem">
          <div style="font-size:2.5rem;margin-bottom:1rem">◈</div>
          <p class="text-muted">No chapters yet.</p>
          @if (auth.isEditor()) {
            <a routerLink="/lessons/new" class="btn btn-primary" style="margin-top:1rem">
              ＋ Create First Chapter
            </a>
          }
        </div>
      } @else {

        @for (ch of chapters(); track ch.id) {
          <div class="card" style="margin-bottom:1.25rem">

            <!-- Chapter header -->
            <div style="display:flex;align-items:flex-start;
                        justify-content:space-between;gap:1rem;margin-bottom:0.875rem">
              <div style="flex:1;min-width:0">

                <!-- Badges row -->
                <div style="display:flex;align-items:center;gap:0.5rem;
                            flex-wrap:wrap;margin-bottom:6px">
                  @if (ch.chapter_number) {
                    <span class="badge badge-info">
                      Ch. {{ ch.chapter_number }}
                    </span>
                  }
                  @if (ch.level) {
                    <span class="badge" style="color:#fff;border:none"
                          [style.background]="levelColor(ch.level)">
                      {{ ch.level }}
                    </span>
                  }
                  @if (ch.author) {
                    <span class="text-xs text-muted">✍ {{ ch.author }}</span>
                  }
                </div>

                <!-- Labels -->
                <div style="font-weight:700;font-size:1rem;
                            font-family:var(--font-display)">
                  {{ ch.label_gh || ch.label_fr || ch.id }}
                </div>
                @if (ch.label_fr) {
                  <div class="text-sm text-muted">{{ ch.label_fr }}</div>
                }
                @if (ch.description) {
                  <div class="text-xs text-muted"
                       style="margin-top:4px;line-height:1.5;max-width:480px">
                    {{ ch.description }}
                  </div>
                }
                <div class="text-xs text-muted" style="margin-top:4px">
                  <code>{{ ch.id }}</code>
                  · {{ ch.lessons.length }} lesson(s)
                </div>
              </div>

              @if (auth.isEditor()) {
                <div class="flex gap-2" style="flex-shrink:0">
                  <a [routerLink]="['/lessons', ch.id, 'edit']"
                     class="btn btn-secondary btn-sm">Edit</a>
                  <button class="btn btn-ghost btn-sm"
                          style="color:var(--danger)"
                          (click)="promptDelete(ch)">Delete</button>
                </div>
              }
            </div>

            <!-- Lessons list -->
            @if (ch.lessons.length) {
              <div style="display:flex;flex-direction:column;gap:4px;
                          padding-top:0.75rem;border-top:1px solid var(--border)">
                @for (lesson of ch.lessons; track lesson.id) {
                  <div style="display:flex;align-items:center;gap:0.75rem;
                              padding:0.45rem 0.75rem;border-radius:var(--radius);
                              background:var(--bg-elevated)">
                    <div style="flex:1;min-width:0">
                      <span class="text-sm" style="font-weight:500">
                        {{ lesson.label_gh || lesson.id }}
                      </span>
                      @if (lesson.label_fr) {
                        <span class="text-xs text-muted"
                              style="margin-left:0.5rem">
                          {{ lesson.label_fr }}
                        </span>
                      }
                    </div>
                    <span class="badge badge-muted text-xs">
                      {{ lesson.parts.length }} parts
                    </span>
                  </div>
                }
              </div>
            }
          </div>
        }
      }
    </div>

    <app-confirm-modal
      [visible]="showDeleteConfirm()"
      title="Delete Chapter"
      [message]="'Delete &quot;' + (chapterToDelete()?.label_fr || chapterToDelete()?.id || '') + '&quot; and all its lessons?'"
      [danger]="true"
      (confirmed)="executeDelete()"
      (cancelled)="showDeleteConfirm.set(false)" />
  `
})
export class LessonListComponent implements OnInit {
  chapters          = signal<Chapter[]>([]);
  loading           = signal(true);
  exporting         = signal(false);
  importing         = signal(false);
  showDeleteConfirm = signal(false);
  chapterToDelete   = signal<Chapter | null>(null);

  // Sheets import
  showSheetsInput   = signal(false);
  sheetsUrl         = '';
  sheetsLoading     = signal(false);
  sheetsError       = signal('');

  totalLessons = () =>
    this.chapters().reduce((s, ch) => s + (ch.lessons.length), 0);

  constructor(
    private chapterSvc: ChapterService,
    private excel:      ExcelService,
    private sheetsSvc:  SheetsService,
    public  auth:       AuthService,
    private toast:      ToastService,
  ) {}

  async ngOnInit() {
    try {
      this.chapters.set(await this.chapterSvc.getChapters());
    } catch (e: any) {
      this.toast.error('Could not load chapters: ' + e.message);
    } finally {
      this.loading.set(false);
    }
  }

  levelColor(level: string): string {
    return level === 'Beginner'     ? '#27ae60'
         : level === 'Intermediate' ? '#d4843a'
         : '#8e44ad';
  }

  // ── Excel export ─────────────────────────────────────────────

  async exportXlsx() {
    this.exporting.set(true);
    try {
      this.excel.exportChapters(this.chapters());  // sync — SheetJS
      this.toast.success('Excel file downloaded');
    } catch (e: any) {
      this.toast.error('Export failed: ' + e.message);
    } finally {
      this.exporting.set(false);
    }
  }

  // ── Import all chapters ──────────────────────────────────────

  onImportAll(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    (e.target as HTMLInputElement).value = '';
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        let text = ev.target?.result as string;
        let raw: any;
        try { raw = JSON.parse(text); }
        catch {
          // Strip JS variable declaration: const x = [...];
          text = text
            .replace(/^\s*(?:const|let|var)\s+\w+\s*=\s*/, '')
            .trim().replace(/;\s*$/, '');
          raw = JSON.parse(this.jsToJson(text));
        }
        const chapters: any[] = Array.isArray(raw) ? raw : [raw];
        if (!chapters[0]?.id) {
          this.toast.error('Invalid format — expected array of chapters');
          return;
        }
        this.importing.set(true);
        let saved = 0;
        for (const ch of chapters) {
          try {
            await this.chapterSvc.saveChapter(ch);
            saved++;
          } catch (err: any) {
            this.toast.error(`Failed "${ch.id}": ${err.message}`);
          }
        }
        this.chapters.set(await this.chapterSvc.getChapters());
        this.toast.success(`Imported ${saved}/${chapters.length} chapters`);
      } catch (err: any) {
        this.toast.error('Could not parse file: ' + err.message);
      } finally {
        this.importing.set(false);
      }
    };
    reader.readAsText(file);
  }

  // ── Delete ───────────────────────────────────────────────────

  async onImportExcel(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    (e.target as HTMLInputElement).value = '';
    this.importing.set(true);
    try {
      const chapters = await this.excel.importChapters(file);
      let saved = 0;
      for (const ch of chapters) {
        try {
          await this.chapterSvc.saveChapter(ch);
          saved++;
        } catch (err: any) {
          this.toast.error(`Failed to save "${ch.id}": ${err.message}`);
        }
      }
      this.chapters.set(await this.chapterSvc.getChapters());
      this.toast.success(`Imported ${saved}/${chapters.length} chapters from Excel`);

      // Surface any rows that were skipped during a normalized 4-sheet import
      // (e.g. lessons missing a chapter_id) — see excel.service.ts importWarnings
      const warnings = (chapters as any).importWarnings as string[] | undefined;
      if (warnings?.length) {
        for (const w of warnings) this.toast.warning(w);
      }
    } catch (err: any) {
      this.toast.error('Excel import failed: ' + err.message);
    } finally {
      this.importing.set(false);
    }
  }

  promptDelete(ch: Chapter) {
    this.chapterToDelete.set(ch);
    this.showDeleteConfirm.set(true);
  }

  async executeDelete() {
    const ch = this.chapterToDelete();
    if (!ch) return;
    this.showDeleteConfirm.set(false);
    try {
      await this.chapterSvc.deleteChapter(ch.id);
      this.chapters.update(list => list.filter(c => c.id !== ch.id));
      this.toast.success(`"${ch.label_fr || ch.id}" deleted`);
    } catch (e: any) {
      this.toast.error('Delete failed: ' + e.message);
    } finally {
      this.chapterToDelete.set(null);
    }
  }

  // ── Sheets import ────────────────────────────────────────────

  async importFromSheet() {
    if (!this.sheetsUrl.trim()) return;
    this.sheetsLoading.set(true);
    this.sheetsError.set('');
    try {
      const chapters = await this.sheetsSvc.fetchChapters(this.sheetsUrl.trim());
      this.sheetsLoading.set(false);
      this.importing.set(true);
      let saved = 0;
      for (const ch of chapters) {
        try { await this.chapterSvc.saveChapter(ch); saved++; }
        catch (e: any) { this.toast.error(`Failed to save "${ch.id}": ${e.message}`); }
      }
      this.chapters.set(await this.chapterSvc.getChapters());
      this.toast.success(`Imported ${saved}/${chapters.length} chapters from sheet`);
      this.showSheetsInput.set(false);
      this.sheetsUrl = '';
    } catch (e: any) {
      this.sheetsError.set(e.message?.includes('Failed to fetch')
        ? 'Could not reach the sheet. Make sure it is published as CSV.'
        : e.message);
    } finally {
      this.sheetsLoading.set(false);
      this.importing.set(false);
    }
  }

  downloadSample() {
    const header = [
      'chapter_id','chapter_num','chapter_level','chapter_gh','chapter_fr','chapter_en',
      'chapter_description','chapter_author',
      'lesson_id','lesson_gh','lesson_fr','lesson_en',
      'part_id','part_label_gh','part_label_fr','part_label_en',
      'content_gh','content_fr','content_en',
      'question_gh','question_fr','question_en',
      'answers_gh','answers_fr','answers_en',
    ];
    const rows = [
      ['ch1','1','Beginner','Chàp 1 — Alfàbɛ̀t','Chapitre 1 — Alphabet','Chapter 1 — Alphabet',
       'Introduction to the Ghomala alphabet','Author Name',
       'l1-1',"Wòm (Voyelles)",'Les voyelles','Vowels',
       'p1','','','',
       "Ghɔmálá' ŋwɔ' mghɛ wòm: a, e, i, o, u, ə, ʉ, ɔ, ɛ.",
       "Ghɔmálá' a 9 voyelles.",
       "Ghɔmálá' has 9 vowels.",
       "Ghɔmálá' ŋwɔ' mghɛ wòm gə̀?",
       "Combien de voyelles?",
       "How many vowels?",
       '9 | 7 | 5','9 | 7 | 5','9 | 7 | 5'],
      ['ch1','1','Beginner','Chàp 1 — Alfàbɛ̀t','Chapitre 1 — Alphabet','Chapter 1 — Alphabet',
       '','',
       'l1-1',"Wòm (Voyelles)",'Les voyelles','Vowels',
       'p2','','','',
       "Wòm ə sǐ nkàŋ kə 'e'.",
       "La voyelle ə se prononce comme 'e' dans 'le'.",
       "The vowel ə is pronounced like 'a' in 'about'.",
       'Ə sǐ nkàŋ gə̀?','Comment se prononce ə?','How is ə pronounced?',
       "Kə 'e' | Kə 'a' | Kə 'i'",
       "Comme 'e' dans 'le' | Comme 'a' | Comme 'i'",
       "Like 'a' in about | Like 'e' in see | Like 'i'"],
    ];
    const csv = [header, ...rows]
      .map(r => r.map(v => `"${String(v).replace(/"/g,'""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url  = URL.createObjectURL(blob);
    const a    = Object.assign(document.createElement('a'),
                   { href: url, download: 'chapters-sample.csv' });
    document.body.appendChild(a); a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  private jsToJson(s: string): string {
    s = s.trim().replace(/;\s*$/, '').trim();
    s = s.replace(/([{,\n\r]\s*)([a-zA-Z_][a-zA-Z0-9_]*)(\s*):/g, '$1"$2"$3:');
    const result: string[] = [];
    let i = 0; let inDouble = false;
    while (i < s.length) {
      const c = s[i];
      if (c === '\\' && inDouble) { result.push(c, s[i+1]??''); i+=2; continue; }
      if (c === '"') { inDouble = !inDouble; result.push(c); }
      else if (c === "'" && !inDouble) {
        result.push('"'); i++;
        while (i < s.length && s[i] !== "'") {
          if (s[i] === '"') result.push('\\"'); else result.push(s[i]); i++;
        }
        result.push('"');
      } else { result.push(c); }
      i++;
    }
    return result.join('');
  }
}
