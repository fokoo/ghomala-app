import { Component, OnInit, OnDestroy, signal, ViewChildren, QueryList, ElementRef, AfterViewInit, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { ChapterService } from '../../shared/services/chapter.service';
import { AuthService } from '../../shared/services/auth.service';
import { ToastService } from '../../shared/services/toast.service';
import { AutoResizeDirective } from '../../shared/directives/auto-resize.directive';
import { SupabaseService } from '../../shared/services/supabase.service';
import { Chapter, LessonItem, LessonPart, ChapterLevel } from '../../shared/models';

// ── Helpers ──────────────────────────────────────────────────

function blankPart(idx: number): LessonPart {
  return {
    id: 'p' + (idx + 1),
    label_gh: '', label_fr: '', label_en: '',
    content_gh: '', content_fr: '', content_en: '',
    question_gh: '', question_fr: '', question_en: '',
    answers_gh: ['', '', ''],
    answers_fr: ['', '', ''],
    answers_en: ['', '', ''],
  };
}

function blankLesson(idx: number): LessonItem {
  return {
    id: 'l-' + (idx + 1),
    label_gh: '', label_fr: '', label_en: '',
    parts: [blankPart(0)],
  };
}

function blankChapter(): Chapter {
  return {
    id: 'ch' + Date.now(),
    label_gh: '', label_fr: '', label_en: '',
    lessons: [blankLesson(0)],
  };
}

function jsToJson(s: string): string {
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

const DRAFT_KEY = 'ghomala_chapter_draft';

@Component({
  selector: 'app-lesson-form',
  standalone: true,
  imports: [CommonModule, FormsModule, AutoResizeDirective],
  styles: [`
    .part-grid {
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 0.625rem;
    }
    @media (max-width: 900px) {
      .part-grid { grid-template-columns: 1fr; }
    }
    .part-col {}
    textarea.auto { min-height: 60px; resize: none; overflow: hidden; }
    textarea.desc { min-height: 42px; max-height: 120px; resize: none; overflow: hidden; font-size:0.85rem; }
    .lesson-card {
      border-left: 3px solid var(--amber);
    }
    .part-block {
      background: var(--bg-elevated);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      padding: 1rem;
      margin-bottom: 0.875rem;
    }
    .lang-label {
      font-size: 0.7rem;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--text-muted);
      margin-bottom: 0.4rem;
    }
    .answer-row {
      display: flex;
      align-items: center;
      gap: 4px;
      margin-bottom: 4px;
    }
    .answer-num {
      font-size: 0.68rem;
      color: var(--text-muted);
      min-width: 16px;
    }
    .section-divider {
      font-size: 0.68rem;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--text-muted);
      margin: 0.625rem 0 0.4rem;
    }
  `],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ isEdit() ? 'Edit Chapter' : 'New Chapter' }}</h1>
        @if (chapter.label_fr) {
          <p class="text-muted text-sm" style="margin-top:0.25rem">
            {{ chapter.label_fr }}
          </p>
        }
      </div>
      <div class="flex gap-2" style="flex-wrap:wrap">
        @if (hasDraft()) {
          <button class="btn btn-ghost btn-sm" style="color:var(--warning)"
                  (click)="restoreDraft()">
            ⟳ Restore draft for <code style="font-size:0.75rem">{{ chapter.id }}</code>
            ({{ draftSavedAt() }})
          </button>
          <button class="btn btn-ghost btn-sm" style="color:var(--text-muted);padding:0 6px"
                  (click)="clearDraft()" title="Discard draft">✕</button>
        }
        <input type="file" accept=".json,.js,.txt"
               (change)="onJsonFile($event)"
               style="display:none" #jsonInput>
        <button class="btn btn-ghost btn-sm" (click)="jsonInput.click()">
          ⬆ Import JSON
        </button>
        <button class="btn btn-secondary btn-sm" (click)="saveDraftLocally()">
          💾 Save draft
        </button>
        <button class="btn btn-secondary" (click)="goBack()">Cancel</button>
        <button class="btn btn-primary" (click)="save()" [disabled]="saving()">
          @if (saving()) { <span class="loading-spinner"></span> }
          {{ isEdit() ? 'Save Changes' : 'Create Chapter' }}
        </button>
      </div>
    </div>

    @if (draftSavedAt() && !hasDraft()) {
      <!-- nothing -->
    }

    <div class="page-content">

      <!-- ── Chapter metadata ──────────────────────────────── -->
      <div class="card" style="margin-bottom:1.5rem">
        <div class="form-section-title">◈ Chapter</div>
        <div class="form-grid">

          <div class="form-group">
            <label>ID <span class="text-muted" style="font-weight:400;font-size:0.78rem">(unique)</span></label>
            <input [(ngModel)]="chapter.id" placeholder="ch1"
                   style="font-family:var(--font-mono)">
          </div>

          <div class="form-group">
            <label>Chapter Number</label>
            <input type="number" [(ngModel)]="chapter.chapter_number"
                   placeholder="1" min="1" style="width:100px">
          </div>

          <div class="form-group">
            <label>Level</label>
            <select [(ngModel)]="chapter.level">
              <option value="">— none —</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </div>

          <div class="form-group">
            <label>Author</label>
            <input [(ngModel)]="chapter.author" placeholder="Contributor name">
          </div>

          <div class="form-group" style="grid-column:1/-1">
            <label>Description</label>
            <textarea autoResize
                      [(ngModel)]="chapter.description"
                      class="desc"
                      placeholder="Brief description of this chapter…"></textarea>
          </div>

          <div class="form-group">
            <label>Ghomala' label</label>
            <input [(ngModel)]="chapter.label_gh"
                   placeholder="Chàp 1 — Mnyə́ ŋwa'nyə"
                   style="font-family:var(--font-display)">
          </div>
          <div class="form-group">
            <label>French label</label>
            <input [(ngModel)]="chapter.label_fr"
                   placeholder="Chapitre 1 — Alphabet">
          </div>
          <div class="form-group">
            <label>English label</label>
            <input [(ngModel)]="chapter.label_en"
                   placeholder="Chapter 1 — Alphabet">
          </div>
        </div>
      </div>

      <!-- ── Lessons ──────────────────────────────────────── -->
      @for (lesson of chapter.lessons; track lesson.id; let li = $index) {
        <div class="card lesson-card" style="margin-bottom:1.25rem">

          <div style="display:flex;align-items:center;gap:0.75rem;margin-bottom:1rem">
            <span style="font-size:0.7rem;text-transform:uppercase;letter-spacing:0.1em;
                         color:var(--amber);font-weight:700">L{{ li + 1 }}</span>
            <input [(ngModel)]="lesson.id"
                   style="font-family:var(--font-mono);font-size:0.78rem;width:80px;
                          background:transparent;border:none;
                          border-bottom:1px solid var(--border);
                          color:var(--text-muted);padding:2px 4px"
                   placeholder="l1-1">
            <div style="flex:1"></div>
            <button class="btn btn-ghost btn-sm" style="color:var(--danger);padding:0 8px"
                    (click)="removeLesson(li)"
                    [disabled]="chapter.lessons.length === 1">✕</button>
          </div>

          <div class="form-grid" style="margin-bottom:0.75rem">
            <div class="form-group">
              <label>Ghomala' label</label>
              <input [(ngModel)]="lesson.label_gh"
                     style="font-family:var(--font-display)"
                     placeholder="Mnyə́ gighi">
            </div>
            <div class="form-group">
              <label>French label</label>
              <input [(ngModel)]="lesson.label_fr" placeholder="Mnyə́ gighi (Les voyelles)">
            </div>
            <div class="form-group">
              <label>English label</label>
              <input [(ngModel)]="lesson.label_en" placeholder="Mnyə́ gighi (Vowels)">
            </div>
          </div>

          <!-- Lesson audio -->
          <div style="display:flex;align-items:center;gap:0.75rem;margin-bottom:1rem;
                      flex-wrap:wrap">
            <span class="text-xs text-muted">Lesson audio:</span>
            @if (lesson.audio) {
              <audio [src]="lesson.audio" controls
                     style="height:28px;flex:1;min-width:160px"></audio>
              <button class="btn btn-ghost btn-sm" style="color:var(--danger);padding:0 6px"
                      type="button" (click)="removeAudio(lesson)">✕</button>
            }
            <input type="file" accept="audio/*" style="display:none"
                   #lessonAudio (change)="onLessonAudio($event, lesson)">
            <button class="btn btn-secondary btn-sm" type="button"
                    (click)="lessonAudio.click()" [disabled]="uploading()">
              @if (uploading()) { <span class="loading-spinner"></span> }
              {{ lesson.audio ? '⟳' : '♫' }} {{ lesson.audio ? 'Replace' : 'Upload audio' }}
            </button>
          </div>

          <!-- Parts -->
          @for (part of lesson.parts; track part.id; let pi = $index) {
            <div class="part-block">
              <div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.75rem">
                <span style="font-size:0.68rem;text-transform:uppercase;
                             letter-spacing:0.08em;color:var(--text-muted)">
                  Part {{ pi + 1 }}
                </span>
                <input [(ngModel)]="part.id"
                       style="font-family:var(--font-mono);font-size:0.72rem;width:55px;
                              background:transparent;border:none;
                              border-bottom:1px solid var(--border);
                              color:var(--text-muted);padding:2px 4px"
                       placeholder="p1">
                <div style="flex:1"></div>
                <button class="btn btn-ghost btn-sm"
                        style="color:var(--danger);padding:0 6px"
                        (click)="removePart(lesson, pi)"
                        [disabled]="lesson.parts.length === 1">✕</button>
              </div>

              <!-- Part labels -->
              <div class="part-grid" style="margin-bottom:0.75rem">
                <div class="part-col">
                  <div class="lang-label">Title (Ghomala')</div>
                  <input [(ngModel)]="part.label_gh"
                         style="font-family:var(--font-display);font-size:0.82rem"
                         placeholder="optional title…">
                </div>
                <div class="part-col">
                  <div class="lang-label">Title (Français)</div>
                  <input [(ngModel)]="part.label_fr"
                         style="font-size:0.82rem" placeholder="titre optionnel…">
                </div>
                <div class="part-col">
                  <div class="lang-label">Title (English)</div>
                  <input [(ngModel)]="part.label_en"
                         style="font-size:0.82rem" placeholder="optional title…">
                </div>
              </div>

              <!-- Part audio -->
              <div style="display:flex;align-items:center;gap:0.625rem;
                          margin-bottom:0.75rem;flex-wrap:wrap">
                <span class="text-xs text-muted">Part audio:</span>
                @if (part.audio) {
                  <audio [src]="part.audio" controls
                         style="height:24px;flex:1;min-width:140px"></audio>
                  <button class="btn btn-ghost btn-sm"
                          style="color:var(--danger);padding:0 5px"
                          type="button" (click)="removeAudio(part)">✕</button>
                }
                <input type="file" accept="audio/*" style="display:none"
                       #partAudio (change)="onPartAudio($event, part)">
                <button class="btn btn-ghost btn-sm" type="button"
                        (click)="partAudio.click()" [disabled]="uploading()">
                  {{ part.audio ? '⟳' : '♫' }} {{ part.audio ? 'Replace' : 'Add audio' }}
                </button>
              </div>

              <!-- Content -->
              <div class="lang-label">Content</div>
              <div class="part-grid" style="margin-bottom:0.875rem">
                <div class="part-col">
                  <div class="lang-label">Ghomala'</div>
                  <textarea autoResize [(ngModel)]="part.content_gh"
                            class="auto"
                            style="font-family:var(--font-display);font-size:0.85rem"
                            placeholder="Ghɔmálá' ŋwɔ'…"></textarea>
                </div>
                <div class="part-col">
                  <div class="lang-label">Français</div>
                  <textarea autoResize [(ngModel)]="part.content_fr"
                            class="auto"
                            style="font-size:0.85rem"
                            placeholder="Ghɔmálá' a…"></textarea>
                </div>
                <div class="part-col">
                  <div class="lang-label">English</div>
                  <textarea autoResize [(ngModel)]="part.content_en"
                            class="auto"
                            style="font-size:0.85rem"
                            placeholder="Ghɔmálá' has…"></textarea>
                </div>
              </div>

              <!-- Question & Answers -->
              <div class="lang-label">
                Question &amp; Answers
                <span style="text-transform:none;letter-spacing:0;margin-left:4px;
                             opacity:0.7">(answer 1 = correct)</span>
              </div>
              <div class="part-grid">
                @for (lang of langs; track lang.key) {
                  <div class="part-col">
                    <div class="lang-label">{{ lang.label }}</div>
                    <input [ngModel]="getQ(part, lang.key)"
                           (ngModelChange)="setQ(part, lang.key, $event)"
                           style="font-size:0.85rem;margin-bottom:6px"
                           [style.font-family]="lang.key==='gh' ? 'var(--font-display)' : 'inherit'"
                           [placeholder]="lang.qPlaceholder">
                    @for (a of getA(part, lang.key); track $index; let ai = $index) {
                      <div class="answer-row">
                        <span class="answer-num">{{ ai + 1 }}.</span>
                        <input [ngModel]="getA(part, lang.key)[ai]"
                               (ngModelChange)="setA(part, lang.key, ai, $event)"
                               style="font-size:0.82rem"
                               [style.font-family]="lang.key==='gh' ? 'var(--font-display)' : 'inherit'"
                               [placeholder]="ai===0 ? lang.correct : lang.wrong">
                      </div>
                    }
                  </div>
                }
              </div>
            </div>
          }

          <button class="btn btn-ghost btn-sm" (click)="addPart(lesson)">
            ＋ Add Part
          </button>
        </div>
      }

      <button class="btn btn-secondary btn-sm" style="margin-bottom:1.5rem"
              (click)="addLesson()">
        ＋ Add Lesson
      </button>

      <div class="flex gap-2" style="justify-content:flex-end;padding-bottom:2rem">
        <button class="btn btn-secondary btn-sm" (click)="saveDraftLocally()">
          💾 Save draft locally
        </button>
        <button class="btn btn-secondary" (click)="goBack()">Cancel</button>
        <button class="btn btn-primary btn-lg" (click)="save()" [disabled]="saving()">
          @if (saving()) { <span class="loading-spinner"></span> }
          {{ isEdit() ? 'Save Changes' : 'Create Chapter' }}
        </button>
      </div>
    </div>
  `
})
export class LessonFormComponent implements OnInit, OnDestroy {
  chapter: Chapter = blankChapter();
  isEdit       = signal(false);
  saving       = signal(false);
  hasDraft     = signal(false);
  draftSavedAt = signal('');

  readonly langs = [
    { key: 'gh', label: "Ghomala'", qPlaceholder: 'Pù…?', correct: 'Pa\' Pəpuŋ', wrong: 'Pa\' Pɔ\'' },
    { key: 'fr', label: 'Français', qPlaceholder: 'Comment…?', correct: 'Bonne réponse', wrong: 'Mauvaise' },
    { key: 'en', label: 'English',  qPlaceholder: 'How…?',     correct: 'Correct answer', wrong: 'Wrong answer' },
  ];

  private autoSaveTimer: any = null;

  uploading = signal(false);

  constructor(
    private chapterSvc: ChapterService,
    private supa:       SupabaseService,
    private zone:       NgZone,
    public  auth:       AuthService,
    private toast:      ToastService,
    private router:     Router,
    private route:      ActivatedRoute,
  ) {}

  async ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.isEdit.set(true);
      try {
        const ch = await this.chapterSvc.getChapter(id);
        if (ch) {
          this.chapter = ch;
          const draft = this.loadDraft(id);
          if (draft) {
            this.hasDraft.set(true);
            this.draftSavedAt.set(draft.savedAt);
          }
        }
      } catch (e: any) {
        this.toast.error('Could not load chapter: ' + e.message);
      }
    } else {
      const draft = this.loadDraft('__new__');
      if (draft) {
        this.hasDraft.set(true);
        this.draftSavedAt.set(draft.savedAt);
      }
    }
    // Auto-save every 60 seconds
    this.autoSaveTimer = setInterval(() => this.saveDraftLocally(true), 60_000);
  }

  ngOnDestroy() { clearInterval(this.autoSaveTimer); }

  // ── Q&A helpers ──────────────────────────────────────────────

  getQ(part: LessonPart, lang: string): string {
    return lang === 'gh' ? part.question_gh ?? ''
         : lang === 'fr' ? part.question_fr ?? ''
         : part.question_en ?? '';
  }

  setQ(part: LessonPart, lang: string, val: string) {
    if (lang === 'gh') part.question_gh = val;
    else if (lang === 'fr') part.question_fr = val;
    else part.question_en = val;
  }

  getA(part: LessonPart, lang: string): string[] {
    if (lang === 'gh') return part.answers_gh ?? (part.answers_gh = ['','','']);
    if (lang === 'fr') return part.answers_fr ?? (part.answers_fr = ['','','']);
    return part.answers_en ?? (part.answers_en = ['','','']);
  }

  setA(part: LessonPart, lang: string, i: number, val: string) {
    this.getA(part, lang)[i] = val;
  }

  // ── Structure helpers ────────────────────────────────────────

  addLesson() {
    this.chapter.lessons.push(blankLesson(this.chapter.lessons.length));
  }

  removeLesson(i: number) {
    if (this.chapter.lessons.length > 1) this.chapter.lessons.splice(i, 1);
  }

  addPart(lesson: LessonItem) {
    lesson.parts.push(blankPart(lesson.parts.length));
  }

  removePart(lesson: LessonItem, i: number) {
    if (lesson.parts.length > 1) lesson.parts.splice(i, 1);
  }

  // ── Local draft ──────────────────────────────────────────────

  saveDraftLocally(silent = false) {
    const key = DRAFT_KEY + '_' + (this.chapter.id || '__new__');
    const now = new Date().toLocaleTimeString();
    localStorage.setItem(key, JSON.stringify({ chapter: this.chapter, savedAt: now }));
    this.hasDraft.set(true);
    this.draftSavedAt.set(now);
    if (!silent) this.toast.success('Draft saved locally at ' + now);
  }

  restoreDraft() {
    const key = DRAFT_KEY + '_' + (this.chapter.id || '__new__');
    const saved = localStorage.getItem(key);
    if (!saved) return;
    try {
      const { chapter } = JSON.parse(saved);
      this.chapter = chapter;
      this.hasDraft.set(false);
      this.toast.success('Draft restored');
    } catch { this.toast.error('Could not restore draft'); }
  }

  clearDraft() {
    localStorage.removeItem(DRAFT_KEY + '_' + (this.chapter.id || '__new__'));
    this.hasDraft.set(false);
    this.draftSavedAt.set('');
    this.toast.success('Draft cleared');
  }

  private loadDraft(id: string) {
    const saved = localStorage.getItem(DRAFT_KEY + '_' + id);
    if (!saved) return null;
    try { return JSON.parse(saved); } catch { return null; }
  }

  // ── JSON import ──────────────────────────────────────────────

  onJsonFile(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    (e.target as HTMLInputElement).value = '';
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        let text = ev.target?.result as string;
        // Strip JS var declaration if present
        text = text
          .replace(/^\s*(?:const|let|var)\s+\w+\s*=\s*/, '')
          .trim().replace(/;\s*$/, '');
        let raw: any;
        try { raw = JSON.parse(text); }
        catch { raw = JSON.parse(jsToJson(text)); }

        const ch: Chapter = Array.isArray(raw) ? raw[0] : raw;
        if (!ch?.id || !Array.isArray(ch.lessons)) {
          this.toast.error('Expected { id, label_gh, label_fr, label_en, lessons: [...] }');
          return;
        }
        this.chapter = ch;
        localStorage.removeItem(DRAFT_KEY + '_' + ch.id);
        this.hasDraft.set(false);
        this.toast.success(
          `Loaded "${ch.label_fr || ch.label_gh}" — ${ch.lessons.length} lesson(s)` +
          (Array.isArray(raw) && raw.length > 1
            ? `. File has ${raw.length} chapters — use "Import All" on the list page.`
            : '')
        );
      } catch (err: any) {
        this.toast.error('Parse error: ' + err.message);
      }
    };
    reader.readAsText(file);
  }

  // ── Audio upload ──────────────────────────────────────────────

  removeAudio(target: { audio?: string }) {
    target.audio = undefined;
  }

  async onLessonAudio(e: Event, lesson: LessonItem) {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    (e.target as HTMLInputElement).value = '';
    lesson.audio = await this.uploadAudio(file, `lesson-${lesson.id}`);
  }

  async onPartAudio(e: Event, part: LessonPart) {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    (e.target as HTMLInputElement).value = '';
    part.audio = await this.uploadAudio(file, `part-${part.id}`);
  }

  private async uploadAudio(file: File, name: string): Promise<string | undefined> {
    this.uploading.set(true);
    try {
      const ext  = file.name.split('.').pop() ?? 'webm';
      const path = `lesson-audio/${name}.${ext}`;
      const { error } = await this.zone.runOutsideAngular(() =>
        this.supa.storage.from('word-media').upload(path, file, { upsert: true, contentType: file.type })
      );
      if (error) throw error;
      return this.supa.storage.from('word-media').getPublicUrl(path).data.publicUrl;
    } catch (e: any) {
      this.toast.error('Audio upload failed: ' + e.message);
      return undefined;
    } finally {
      this.uploading.set(false);
    }
  }

  // ── Save to Supabase ─────────────────────────────────────────

  async save() {
    if (!this.chapter.id?.trim()) {
      this.toast.error('Chapter ID is required'); return;
    }
    if (!this.chapter.label_fr?.trim() && !this.chapter.label_gh?.trim()) {
      this.toast.error('At least one label is required'); return;
    }
    this.saving.set(true);
    try {
      await this.chapterSvc.saveChapter(this.chapter);
      this.clearDraft();
      this.toast.success(
        `"${this.chapter.label_fr || this.chapter.label_gh}" saved`
      );
      this.router.navigate(['/lessons']);
    } catch (e: any) {
      this.toast.error('Save failed: ' + e.message);
    } finally {
      this.saving.set(false);
    }
  }

  goBack() { this.router.navigate(['/lessons']); }
}
