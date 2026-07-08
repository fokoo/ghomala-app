import { Component, OnInit, signal, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { WordService } from '../../shared/services/word.service';
import { AuthService } from '../../shared/services/auth.service';
import { ToastService } from '../../shared/services/toast.service';
import { TagInputComponent } from '../../shared/components/tag-input.component';
import { GhomalaKeyboardComponent } from '../../shared/components/ghomala-keyboard.component';
import { AudioRecorderComponent } from '../../shared/components/audio-recorder.component';
import { Word } from '../../shared/models';
import { generateIdGhom } from '../../shared/services/word-expander';

// ── WordDraft — flat schema ────────────────────────────────────
interface WordDraft {
  id?: string;
  id_ghom?: string;
  ghomala: string;
  french: string[];
  english: string[];
  class_gram: string[];
  author?: string;
  validated_bool: boolean;
  audio_ghomala?: string;
}

const WORD_DRAFT_KEY = 'ghomala_word_draft';

function blankDraft(): WordDraft {
  return {
    ghomala: '',
    french: [],
    english: [],
    class_gram: [],
    validated_bool: false,
  };
}

function wordToDraft(w: Word): WordDraft {
  return {
    id:             w.id,
    id_ghom:        w.id_ghom,
    ghomala:        w.ghomala ?? '',
    french:         w.french  ?? [],
    english:        w.english ?? [],
    class_gram:     w.class_gram ?? [],
    author:         w.author,
    validated_bool: w.validated_bool ?? false,
    audio_ghomala:  w.audio_ghomala,
  };
}

@Component({
  selector: 'app-word-form',
  standalone: true,
  imports: [CommonModule, FormsModule, TagInputComponent, RouterLink, GhomalaKeyboardComponent, AudioRecorderComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ isEdit() ? 'Edit Word' : isNextAudio() ? 'Record Audio' : 'New Word' }}</h1>
        @if (draft.ghomala) {
          <p class="text-muted text-sm" style="margin-top:0.25rem;font-family:var(--font-display);font-size:1.1rem">
            {{ draft.ghomala }}
          </p>
        }
      </div>
      <div class="flex gap-2">
        @if (isNextAudio()) {
          <button class="btn btn-secondary" (click)="skipToNext()" [disabled]="saving()">Skip →</button>
        }
        <button class="btn btn-ghost btn-sm" (click)="saveDraftLocally()"
                title="Save draft locally without uploading">💾</button>
        <button class="btn btn-secondary" (click)="goBack()">Cancel</button>
        <button class="btn btn-primary" (click)="save()" [disabled]="saving()">
          @if (saving()) { <span class="loading-spinner"></span> }
          {{ isEdit() ? 'Save Changes' : 'Create Word' }}
        </button>
      </div>
    </div>

    @if (saveError()) {
      <div class="alert alert-error"
           style="margin:0 0 1rem;padding:0.625rem 1rem;display:flex;align-items:center;gap:0.75rem">
        <span>✕</span>
        <div style="flex:1">
          <strong>Save failed</strong>
          <div class="text-sm" style="margin-top:2px">{{ saveError() }}</div>
        </div>
        <button class="btn btn-ghost btn-sm btn-icon" (click)="saveError.set('')">✕</button>
      </div>
    }

    @if (hasDraft()) {
      <div style="display:flex;align-items:center;gap:0.75rem;flex-wrap:wrap;
                  padding:0.625rem 1rem;background:var(--bg-elevated);
                  border:1px solid var(--amber);border-radius:var(--radius);
                  margin-bottom:0.875rem">
        <span style="color:var(--amber);font-size:0.85rem">
          💾 Unsaved draft from {{ draftSavedAt() }}
        </span>
        <button class="btn btn-secondary btn-sm" (click)="restoreDraft()">
          ⟳ Restore draft
        </button>
        <button class="btn btn-ghost btn-sm" style="color:var(--text-muted)"
                (click)="clearDraft()">✕ Discard</button>
      </div>
    }

    <div class="page-content">
      @if (loading()) {
        <div class="loading-overlay"><div class="loading-spinner"></div> Loading…</div>
      } @else if (allDone()) {
        <div class="card" style="text-align:center;padding:4rem">
          <div style="font-size:3rem;margin-bottom:1rem">🎉</div>
          <h2 style="color:var(--success);margin-bottom:0.5rem">All words have audio!</h2>
          <a routerLink="/words" class="btn btn-primary" style="margin-top:1.5rem">Back to Word List</a>
        </div>
      } @else {

        @if (isNextAudio()) {
          <div class="alert alert-warning" style="margin-bottom:1.5rem">
            <span>♫</span>
            <span>Add audio for <strong>{{ draft.ghomala }}</strong>, then Save to advance.</span>
          </div>

          <div class="card" style="margin-bottom:1.5rem;border-color:var(--amber)">
            <div class="form-section-title">♫ Audio Recording</div>

            @if (draft.audio_ghomala) {
              <div class="audio-player" style="margin-bottom:0.75rem">
                <button class="audio-play-btn" (click)="playAudio()" type="button">▶</button>
                <span class="text-sm" style="flex:1">
                  @if (pendingAudioFile()) {
                    {{ pendingAudioFile()!.name }}
                    <span style="color:var(--warning)"> (pending save)</span>
                  } @else { Current recording }
                </span>
                <button class="btn btn-ghost btn-sm btn-icon" (click)="removeAudio()" type="button">✕</button>
              </div>
            }

            <div class="tabs" style="margin-bottom:0.75rem;border-bottom:1px solid var(--border)">
              <div class="tab" [class.active]="audioTab==='record'"
                   (click)="audioTab='record'" style="padding:0.4rem 0.875rem;font-size:0.8rem">
                ● Record
              </div>
              <div class="tab" [class.active]="audioTab==='upload'"
                   (click)="audioTab='upload'" style="padding:0.4rem 0.875rem;font-size:0.8rem">
                ⬆ Upload file
              </div>
            </div>

            @if (audioTab === 'record') {
              <app-audio-recorder (recorded)="onAudioRecorded($event)" />
            }
            @if (audioTab === 'upload') {
              <input type="file" accept="audio/*" (change)="onAudioFile($event)"
                     style="display:none" #audioFileInputTop>
              <button class="btn btn-primary" (click)="audioFileInputTop.click()" type="button">
                {{ draft.audio_ghomala ? '⟳ Replace Audio' : '♫ Choose Audio File' }}
              </button>
            }
          </div>
        }

        <!-- Ghomala Keyboard -->
        <div class="card" style="margin-bottom:1.5rem;padding:0.875rem 1.25rem">
          <div style="font-size:0.72rem;text-transform:uppercase;letter-spacing:0.1em;
                      color:var(--text-muted);margin-bottom:4px">
            Special Characters — click to insert at cursor
          </div>
          <app-ghomala-keyboard (insert)="insertChar($event)" />
        </div>

        <!-- Core Identity -->
        <div class="card" style="margin-bottom:1.5rem">
          <div class="form-section-title">◈ Core Identity</div>
          <div class="form-grid">

            <div class="form-group">
              <label>
                ID (Ghom)
                <span style="color:var(--text-muted);font-weight:400;margin-left:4px">auto-generated</span>
              </label>
              <div style="display:flex;gap:0.5rem;align-items:center">
                <input [(ngModel)]="draft.id_ghom"
                       placeholder="auto"
                       style="font-family:var(--font-mono);flex:1">
                <button type="button" class="btn btn-secondary btn-sm"
                        (click)="generateId()" title="Generate from ghomala">
                  ⟳ Generate
                </button>
              </div>
              <div class="form-hint">
                Unique bijective ID derived from the Ghomala' text.
                Used as the audio filename — audio/&#123;id_ghom&#125;.m4a
              </div>
            </div>

            <div class="form-group">
              <label>Ghomala' word or expression *</label>
              <input #wordInput
                     [(ngModel)]="draft.ghomala"
                     (ngModelChange)="onWordChange($event)"
                     (focus)="setActiveInput(wordInput)"
                     placeholder="Enter a word or an expression"
                     style="font-size:1.2rem;font-family:var(--font-display)">
              <div class="form-hint">
                One word OR one expression. Each word/expression gets its own audio.
              </div>
            </div>

            <div class="form-group" style="grid-column:1/-1">
              <label>Class / Tags</label>
              <app-tag-input [(ngModel)]="draft.class_gram" placeholder="N, V, Exp, Greeting…" />
            </div>

            <div class="form-group">
              <label>Author</label>
              <input #authorInput
                     [(ngModel)]="draft.author"
                     (focus)="setActiveInput(authorInput)"
                     placeholder="Contributor name">
            </div>

            <div class="form-group" style="display:flex;align-items:center;gap:0.5rem">
              <label style="margin:0">
                <input type="checkbox" [(ngModel)]="draft.validated_bool"
                       style="width:auto;margin-right:6px">
                Validated
              </label>
            </div>
          </div>
        </div>

        <!-- Translations -->
        <div class="card" style="margin-bottom:1.5rem">
          <div class="form-section-title">◈ Translations</div>
          <div class="form-grid">
            <div class="form-group">
              <label>French</label>
              <app-tag-input [(ngModel)]="draft.french" placeholder="Add a translation, press Enter" />
            </div>
            <div class="form-group">
              <label>English</label>
              <app-tag-input [(ngModel)]="draft.english" placeholder="Add a translation, press Enter" />
            </div>
          </div>
        </div>

        <!-- Audio (when not in record-audio workflow) -->
        @if (!isNextAudio()) {
          <div class="card" style="margin-bottom:1.5rem">
            <div class="form-section-title">♫ Audio</div>

            @if (draft.audio_ghomala) {
              <div class="audio-player" style="margin-bottom:0.75rem">
                <button class="audio-play-btn" (click)="playAudio()" type="button">▶</button>
                <span class="text-sm" style="flex:1">
                  @if (pendingAudioFile()) {
                    {{ pendingAudioFile()!.name }}
                    <span style="color:var(--warning)"> (pending save)</span>
                  } @else { Current recording }
                </span>
                <button class="btn btn-ghost btn-sm btn-icon" (click)="removeAudio()" type="button">✕</button>
              </div>
            }

            <div class="tabs" style="margin-bottom:0.75rem;border-bottom:1px solid var(--border)">
              <div class="tab" [class.active]="audioTab==='record'"
                   (click)="audioTab='record'" style="padding:0.4rem 0.875rem;font-size:0.8rem">
                ● Record
              </div>
              <div class="tab" [class.active]="audioTab==='upload'"
                   (click)="audioTab='upload'" style="padding:0.4rem 0.875rem;font-size:0.8rem">
                ⬆ Upload file
              </div>
            </div>

            @if (audioTab === 'record') {
              <app-audio-recorder (recorded)="onAudioRecorded($event)" />
            }
            @if (audioTab === 'upload') {
              <input type="file" accept="audio/*" (change)="onAudioFile($event)"
                     style="display:none" #audioFileInput>
              <button class="btn btn-primary" (click)="audioFileInput.click()" type="button">
                {{ draft.audio_ghomala ? '⟳ Replace Audio' : '♫ Choose Audio File' }}
              </button>
            }
          </div>
        }

        <div class="flex gap-2" style="justify-content:flex-end;padding-bottom:2rem">
          <button class="btn btn-secondary" (click)="goBack()">Cancel</button>
          <button class="btn btn-primary btn-lg" (click)="save()" [disabled]="saving()">
            @if (saving()) { <span class="loading-spinner"></span> }
            {{ isEdit() ? 'Save Changes' : 'Create Word' }}
          </button>
        </div>
      }
    </div>
  `
})
export class WordFormComponent implements OnInit {
  draft: WordDraft = blankDraft();

  isEdit       = signal(false);
  loading      = signal(false);
  saving       = signal(false);
  saveError    = signal('');
  isNextAudio  = signal(false);
  allDone      = signal(false);
  wordId       = signal<string | null>(null);

  audioTab: 'record' | 'upload' = 'record';
  hasDraft    = signal(false);
  draftSavedAt = signal('');
  pendingAudioFile = signal<File | null>(null);

  private activeInput: HTMLInputElement | null = null;
  private idManuallyEdited = false;

  constructor(
    private wordSvc: WordService,
    public  auth:    AuthService,
    private toast:   ToastService,
    private router:  Router,
    private route:   ActivatedRoute,
  ) {}

  async ngOnInit() {
    const id   = this.route.snapshot.paramMap.get('id');
    const mode = this.route.snapshot.data['mode'] ?? this.route.snapshot.queryParamMap.get('mode');

    if (id && id !== 'new') {
      this.isEdit.set(true);
      this.wordId.set(id);
      this.loading.set(true);
      try {
        const w = await this.wordSvc.getWord(id);
        if (w) this.draft = wordToDraft(w);
      } catch (e: any) {
        this.toast.error('Could not load word: ' + e.message);
      } finally {
        this.loading.set(false);
      }
    }

    if (mode === 'record-audio'
        || this.route.snapshot.data['nextAudio'] === true
        || this.route.snapshot.url.some(s => s.path === 'next-audio')) {
      this.isNextAudio.set(true);
      await this.loadNextWithoutAudio();
    } else {
      // Check for unsaved local draft
      const saved = this.loadDraftFromStorage();
      if (saved) {
        this.hasDraft.set(true);
        this.draftSavedAt.set(saved.savedAt);
      }
    }
  }

  // ── Keyboard / focus helpers ─────────────────────────────────

  setActiveInput(el: HTMLInputElement) { this.activeInput = el; }

  insertChar(ch: string) {
    const el = this.activeInput;
    if (!el) { this.draft.ghomala += ch; return; }
    const start = el.selectionStart ?? el.value.length;
    const end   = el.selectionEnd   ?? el.value.length;
    const before = el.value.slice(0, start);
    const after  = el.value.slice(end);
    const newVal = before + ch + after;

    if (el.id === 'wordInput' || el === document.activeElement) {
      // Try to find which draft field this input is bound to via its model
      this.draft.ghomala = newVal;
    }
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + ch.length, start + ch.length);
    });
  }

  onWordChange(val: string) {
    if (!this.idManuallyEdited) {
      this.draft.id_ghom = val.trim() ? generateIdGhom(val) : undefined;
    }
  }

  generateId() {
    if (this.draft.ghomala?.trim()) {
      this.draft.id_ghom = generateIdGhom(this.draft.ghomala);
      this.idManuallyEdited = true;
      this.toast.success('ID generated: ' + this.draft.id_ghom);
    } else {
      this.toast.error("Enter the Ghomala' word first");
    }
  }

  // ── Audio ─────────────────────────────────────────────────────

  onAudioRecorded(file: File) {
    this.pendingAudioFile.set(file);
    if (this.draft.audio_ghomala?.startsWith('blob:')) {
      URL.revokeObjectURL(this.draft.audio_ghomala);
    }
    this.draft.audio_ghomala = URL.createObjectURL(file);
  }

  onAudioFile(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    (e.target as HTMLInputElement).value = '';
    this.pendingAudioFile.set(file);
    if (this.draft.audio_ghomala?.startsWith('blob:')) {
      URL.revokeObjectURL(this.draft.audio_ghomala);
    }
    this.draft.audio_ghomala = URL.createObjectURL(file);
  }

  removeAudio() {
    this.pendingAudioFile.set(null);
    this.draft.audio_ghomala = undefined;
  }

  playAudio() {
    if (this.draft.audio_ghomala) new Audio(this.draft.audio_ghomala).play();
  }

  // ── Skip to next word without audio ──────────────────────────

  async loadNextWithoutAudio() {
    this.loading.set(true);
    this.pendingAudioFile.set(null);
    try {
      const w = await this.wordSvc.getNextWordWithoutAudio(this.wordId() ?? undefined);
      if (w) {
        this.draft = wordToDraft(w);
        this.isEdit.set(true);
        this.wordId.set(w.id!);
        this.allDone.set(false);
      } else {
        this.allDone.set(true);
      }
    } catch (e: any) {
      this.toast.error(e.message);
    } finally {
      this.loading.set(false);
    }
  }

  async skipToNext() { await this.loadNextWithoutAudio(); }

  // ── Local draft ──────────────────────────────────────────────────

  saveDraftLocally(silent = false) {
    const now = new Date().toLocaleTimeString();
    const entry = { draft: this.draft, savedAt: now };
    localStorage.setItem(WORD_DRAFT_KEY, JSON.stringify(entry));
    this.hasDraft.set(true);
    this.draftSavedAt.set(now);
    if (!silent) this.toast.success('Draft saved locally at ' + now);
  }

  restoreDraft() {
    const saved = this.loadDraftFromStorage();
    if (!saved) return;
    this.draft = saved.draft;
    this.hasDraft.set(false);
    this.draftSavedAt.set('');
    this.toast.success('Draft restored: "' + this.draft.ghomala + '"');
  }

  clearDraft() {
    localStorage.removeItem(WORD_DRAFT_KEY);
    this.hasDraft.set(false);
    this.draftSavedAt.set('');
  }

  private loadDraftFromStorage(): { draft: WordDraft; savedAt: string } | null {
    try {
      const raw = localStorage.getItem(WORD_DRAFT_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch { return null; }
  }

  // ── Save ──────────────────────────────────────────────────────

  async save() {
    if (!this.draft.ghomala?.trim()) {
      this.toast.error("Word or expression in Ghomala' is required");
      return;
    }
    if (!this.draft.id_ghom) {
      this.draft.id_ghom = generateIdGhom(this.draft.ghomala);
    }

    this.saving.set(true);
    this.saveError.set('');

    const timeout = setTimeout(() => {
      if (this.saving()) {
        this.saving.set(false);
        this.saveError.set('Save timed out after 30 seconds. Check your connection and try again.');
      }
    }, 30_000);

    try {
      const payload: Partial<Word> = {
        ghomala:        this.draft.ghomala.trim(),
        id_ghom:        this.draft.id_ghom,
        french:         this.draft.french,
        english:        this.draft.english,
        class_gram:     this.draft.class_gram,
        author:         this.draft.author,
        validated_bool: this.draft.validated_bool,
        audio_ghomala:  this.draft.audio_ghomala,
      };

      if (this.pendingAudioFile()) {
        try {
          payload.audio_ghomala = await this.wordSvc.uploadAudio(
            this.pendingAudioFile()!, this.draft.id_ghom!
          );
          this.draft.audio_ghomala = payload.audio_ghomala;
          this.pendingAudioFile.set(null);
        } catch (audioErr: any) {
          const msg = 'Audio upload failed: ' + (audioErr.message ?? audioErr);
          this.toast.warning(msg + ' — word will be saved without audio.');
          payload.audio_ghomala = this.draft.audio_ghomala?.startsWith('blob:')
            ? undefined
            : this.draft.audio_ghomala;
        }
      }

      if (this.isEdit() && this.wordId()) {
        const updated = await this.wordSvc.updateWord(this.wordId()!, payload);
        this.draft = wordToDraft(updated);
        this.clearDraft();
        this.toast.success(`"${updated.ghomala}" saved`);
        if (this.isNextAudio()) setTimeout(() => this.loadNextWithoutAudio(), 900);
      } else {
        const created = await this.wordSvc.createWord(payload);
        this.toast.success(`"${created.ghomala}" created`);
        this.isEdit.set(true);
        this.wordId.set(created.id!);
        this.idManuallyEdited = true;
        this.draft = wordToDraft(created);
        this.clearDraft();
        this.router.navigate(['/words', created.id, 'edit'], { replaceUrl: true });
      }
    } catch (e: any) {
      const msg = e?.message || e?.error?.message || JSON.stringify(e) || 'Unknown error';
      this.saveError.set(msg);
      this.toast.error('Save failed: ' + msg);
    } finally {
      clearTimeout(timeout);
      this.saving.set(false);
    }
  }

  goBack() { this.router.navigate(['/words']); }
}
