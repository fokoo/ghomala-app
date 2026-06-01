import { Component, OnInit, signal, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { WordService } from '../../shared/services/word.service';
import { AuthService } from '../../shared/services/auth.service';
import { ToastService } from '../../shared/services/toast.service';
import { TagInputComponent } from '../../shared/components/tag-input.component';
import { GhomalaKeyboardComponent } from '../../shared/components/ghomala-keyboard.component';
import { SheetsService } from '../../shared/services/sheets.service';
import { AudioRecorderComponent } from '../../shared/components/audio-recorder.component';
import { Word } from '../../shared/models';

// ── Ghomala Bijective ID encoder ─────────────────────────────
class GhomalaBijective {
  private readonly alphabet: string[] = [
    ' ','b','c','d','f','g','h','j','k','l','n','p','q','r','s','t','v','w','x','y','z',
    'ŋ','ø','m','m̌','ḿ','m̂','m̀','ɑ','ɑ̌','ɑ̂','ɑ́','ɑ̀','u','ʉ','ə','ɛ','ɔ','a','à','á',
    'â','ǎ','i','ì','í','î','ǐ','e','è','é','ê','ě','ɛ̀','ɛ́','ɛ̂','ɛ̌','ə̀','ə́','ə̂',
    'ə̌','ù','ú','û','ǔ','ʉ̀','ʉ́','ʉ̂','ʉ̌','o','ò','ó','ô','ǒ','ɔ̀','ɔ́','ɔ̂','ɔ̌',"'"
  ];
  private readonly base62 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  private readonly gBase: bigint;
  private readonly charMap: Map<string, number>;

  constructor() {
    this.gBase  = BigInt(this.alphabet.length);
    this.charMap = new Map(this.alphabet.map((c, i) => [c, i]));
  }

  normalize(text: string): string {
    // Shared normalisation + lowercase for bijective ID encoding
    const svc = new SheetsService();
    return svc.normalizeForId(text)
      .replace(/[@;:.+#*~<>/\\[\]{}|]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  encode(text: string): string {
    const cleaned = this.normalize(text);
    if (!cleaned) return '0';
    let num = 0n;
    // Iterate over grapheme clusters (handles multi-codepoint chars like ə̌)
    const segments = [...new Intl.Segmenter().segment(cleaned)].map(s => s.segment);
    for (const char of segments) {
      const val = this.charMap.get(char);
      if (val !== undefined) num = num * this.gBase + BigInt(val);
    }
    let encoded = '';
    while (num > 0n) {
      encoded = this.base62[Number(num % 62n)] + encoded;
      num /= 62n;
    }
    return encoded || '0';
  }

  decode(id: string): string {
    if (id === '0') return '';
    let num = 0n;
    for (const char of id) {
      const val = this.base62.indexOf(char);
      if (val !== -1) num = num * 62n + BigInt(val);
    }
    let result = '';
    while (num > 0n) {
      result = this.alphabet[Number(num % this.gBase)] + result;
      num /= this.gBase;
    }
    return result;
  }
}

const bijective = new GhomalaBijective();

// ── WordDraft interface ───────────────────────────────────────
interface WordDraft {
  id?: string;
  id_ghom?: string;
  word_ghomala: string;
  others_form_ghomala: string[];
  synonyms: string[];
  antonyms: string[];
  plural_ghomala?: string;
  words_french: string[];
  words_english: string[];
  examples_ghomala: string[];
  examples_french: string[];
  examples_english: string[];
  class_gram: string[];
  author?: string;
  validated_bool: boolean;
  audio_ghomala?: string;
  tone_pattern_ghomala?: string;
  variants_ghomala?: string;
  image_url?: string;
}

function blankDraft(): WordDraft {
  return {
    word_ghomala: '',
    others_form_ghomala: [],
    synonyms: [],
    antonyms: [],
    words_french: [],
    words_english: [],
    examples_ghomala: [],
    examples_french: [],
    examples_english: [],
    class_gram: [],
    validated_bool: false,
  };
}

function wordToDraft(w: Word): WordDraft {
  return {
    id:                   w.id,
    id_ghom:              w.id_ghom,
    word_ghomala:         w.word_ghomala        ?? '',
    others_form_ghomala:  w.others_form_ghomala ?? [],
    synonyms:             w.synonyms            ?? [],
    antonyms:             w.antonyms            ?? [],
    plural_ghomala:       w.plural_ghomala,
    words_french:         w.words_french        ?? [],
    words_english:        w.words_english       ?? [],
    examples_ghomala:     w.examples_ghomala    ?? [],
    examples_french:      w.examples_french     ?? [],
    examples_english:     w.examples_english    ?? [],
    class_gram:           w.class_gram          ?? [],
    author:               w.author,
    validated_bool:       w.validated_bool      ?? false,
    audio_ghomala:        w.audio_ghomala,
    tone_pattern_ghomala: w.tone_pattern_ghomala,
    variants_ghomala:     w.variants_ghomala,
    image_url:            w.image_url,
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
        @if (draft.word_ghomala) {
          <p class="text-muted text-sm" style="margin-top:0.25rem;font-family:var(--font-display);font-size:1.1rem">
            {{ draft.word_ghomala }}
            @if (draft.tone_pattern_ghomala) {
              <span style="font-family:var(--font-mono);font-size:0.85rem;margin-left:0.5rem;color:var(--amber)">
                [{{ draft.tone_pattern_ghomala }}]
              </span>
            }
          </p>
        }
      </div>
      <div class="flex gap-2">
        @if (isNextAudio()) {
          <button class="btn btn-secondary" (click)="skipToNext()" [disabled]="saving()">Skip →</button>
        }
        <button class="btn btn-secondary" (click)="goBack()">Cancel</button>
        <button class="btn btn-primary" (click)="save()" [disabled]="saving()">
          @if (saving()) { <span class="loading-spinner"></span> }
          {{ isEdit() ? 'Save Changes' : 'Create Word' }}
        </button>
      </div>
    </div>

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
            <span>Upload audio for <strong>{{ draft.word_ghomala }}</strong>, then Save to advance.</span>
          </div>

          <!-- Audio card pinned to top in recording workflow -->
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
                <button class="btn btn-ghost btn-sm btn-icon"
                        (click)="removeAudio()" type="button">✕</button>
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

        <!-- ── Ghomala Keyboard ─────────────────────── -->
        <div class="card" style="margin-bottom:1.5rem;padding:0.875rem 1.25rem">
          <div style="font-size:0.72rem;text-transform:uppercase;letter-spacing:0.1em;
                      color:var(--text-muted);margin-bottom:4px">
            Special Characters — click to insert at cursor
          </div>
          <app-ghomala-keyboard (insert)="insertChar($event)" />
        </div>

        <!-- ── Core Identity ───────────────────────── -->
        <div class="card" style="margin-bottom:1.5rem">
          <div class="form-section-title">◈ Core Identity</div>
          <div class="form-grid">

            <div class="form-group">
              <label>
                ID (Ghom)
                <span style="color:var(--text-muted);font-weight:400;margin-left:4px">auto-generated</span>
              </label>
              <div style="display:flex;gap:0.5rem;align-items:center">
                <input #idGhomInput
                       [(ngModel)]="draft.id_ghom"
                       placeholder="e.g. GHM-001 or auto"
                       style="font-family:var(--font-mono);flex:1">
                <button type="button" class="btn btn-secondary btn-sm"
                        (click)="generateId()"
                        title="Generate from word_ghomala">
                  ⟳ Generate
                </button>
              </div>
              <div class="form-hint">
                Unique bijective ID derived from the Ghomala' word.
                Auto-fills when you type the word.
              </div>
            </div>

            <div class="form-group">
              <label>Word in Ghomala' *</label>
              <input #wordInput
                     [(ngModel)]="draft.word_ghomala"
                     (ngModelChange)="onWordChange($event)"
                     (focus)="setActiveInput(wordInput)"
                     placeholder="Enter the word"
                     style="font-size:1.2rem;font-family:var(--font-display)">
            </div>

            <div class="form-group">
              <label>Tone Pattern</label>
              <input #toneInput
                     [(ngModel)]="draft.tone_pattern_ghomala"
                     (focus)="setActiveInput(toneInput)"
                     placeholder="e.g. H-L-H"
                     style="font-family:var(--font-mono)">
              <div class="form-hint">H = High · L = Low · M = Mid</div>
            </div>

            <div class="form-group">
              <label>Plural Form</label>
              <input #pluralInput
                     [(ngModel)]="draft.plural_ghomala"
                     (focus)="setActiveInput(pluralInput)"
                     placeholder="Plural in Ghomala'">
            </div>

            <div class="form-group">
              <label>Variants</label>
              <input #variantsInput
                     [(ngModel)]="draft.variants_ghomala"
                     (focus)="setActiveInput(variantsInput)"
                     placeholder="Dialectal or spelling variants">
            </div>

            <div class="form-group">
              <label>Author / Contributor</label>
              <input [(ngModel)]="draft.author" placeholder="Your name or initials">
            </div>
          </div>
        </div>

        <!-- ── Alternative Forms & Grammar ─────────── -->
        <div class="card" style="margin-bottom:1.5rem">
          <div class="form-section-title">◈ Alternative Forms &amp; Grammar</div>
          <div class="form-grid">
            <div class="form-group">
              <label>Other Forms (Ghomala')</label>
              <app-tag-input [(ngModel)]="draft.others_form_ghomala"
                             placeholder="Add form, press Enter"></app-tag-input>
            </div>
            <div class="form-group">
              <label>Grammatical Class</label>
              <app-tag-input [(ngModel)]="draft.class_gram"
                             placeholder="e.g. noun, verb, adj…"></app-tag-input>
            </div>
            <div class="form-group">
              <label>Synonyms</label>
              <app-tag-input [(ngModel)]="draft.synonyms" placeholder="Add synonym"></app-tag-input>
            </div>
            <div class="form-group">
              <label>Antonyms</label>
              <app-tag-input [(ngModel)]="draft.antonyms" placeholder="Add antonym"></app-tag-input>
            </div>
          </div>
        </div>

        <!-- ── Translations ──────────────────────────── -->
        <div class="card" style="margin-bottom:1.5rem">
          <div class="form-section-title">◈ Translations</div>
          <div class="form-grid">
            <div class="form-group">
              <label>French</label>
              <app-tag-input [(ngModel)]="draft.words_french"
                             placeholder="Add French word, press Enter"></app-tag-input>
            </div>
            <div class="form-group">
              <label>English</label>
              <app-tag-input [(ngModel)]="draft.words_english"
                             placeholder="Add English word, press Enter"></app-tag-input>
            </div>
          </div>
        </div>

        <!-- ── Example Sentences ─────────────────────── -->
        <div class="card" style="margin-bottom:1.5rem">
          <div class="form-section-title">◈ Example Sentences</div>
          <div class="form-grid">
            <div class="form-group">
              <label>In Ghomala'</label>
              <app-tag-input [(ngModel)]="draft.examples_ghomala"
                             placeholder="Add example sentence"></app-tag-input>
            </div>
            <div class="form-group">
              <label>In French</label>
              <app-tag-input [(ngModel)]="draft.examples_french"
                             placeholder="Add French example"></app-tag-input>
            </div>
            <div class="form-group">
              <label>In English</label>
              <app-tag-input [(ngModel)]="draft.examples_english"
                             placeholder="Add English example"></app-tag-input>
            </div>
          </div>
        </div>

        <!-- ── Media ─────────────────────────────────── -->
        <div class="card" style="margin-bottom:1.5rem">
          <div class="form-section-title">◈ Media</div>
          <div class="form-grid">
            <div class="form-group">
              <label>Audio Recording (Ghomala')</label>

              <!-- Existing audio preview -->
              @if (draft.audio_ghomala) {
                <div class="audio-player" style="margin-bottom:0.75rem">
                  <button class="audio-play-btn" (click)="playAudio()" type="button">▶</button>
                  <span class="text-sm" style="flex:1">
                    @if (pendingAudioFile()) {
                      {{ pendingAudioFile()!.name }}
                      <span style="color:var(--warning)"> (pending save)</span>
                    } @else { Current recording }
                  </span>
                  <button class="btn btn-ghost btn-sm btn-icon"
                          (click)="removeAudio()" type="button">✕</button>
                </div>
              }

              <!-- Tabs: Record / Upload -->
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
                <button class="btn btn-secondary btn-sm"
                        (click)="audioFileInput.click()" type="button">
                  {{ draft.audio_ghomala ? '⟳ Replace Audio' : '♫ Choose Audio File' }}
                </button>
                <div class="form-hint" style="margin-top:4px">
                  Accepts .mp3 .wav .ogg .m4a
                </div>
              }
            </div>

            <div class="form-group">
              <label>Image</label>
              @if (draft.image_url) {
                <img [src]="draft.image_url" alt="Word image"
                     style="max-height:120px;border-radius:var(--radius);
                            border:1px solid var(--border);display:block;margin-bottom:0.75rem">
              }
              <input type="file" accept="image/*" (change)="onImageFile($event)"
                     style="display:none" #imgFileInput>
              <button class="btn btn-secondary btn-sm" (click)="imgFileInput.click()" type="button">
                {{ draft.image_url ? '⟳ Replace Image' : '⊕ Upload Image' }}
              </button>
            </div>
          </div>
        </div>

        <!-- ── Review Status ─────────────────────────── -->
        <div class="card" style="margin-bottom:1.5rem">
          <div class="form-section-title">◈ Review Status</div>
          <div class="toggle-wrap">
            <label class="toggle">
              <input type="checkbox" [(ngModel)]="draft.validated_bool">
              <span class="toggle-slider"></span>
            </label>
            <div>
              <div class="text-sm" style="font-weight:500">
                {{ draft.validated_bool ? 'Validated' : 'Pending review' }}
              </div>
              <div class="text-xs text-muted">
                {{ draft.validated_bool
                  ? 'Published — visible to learners'
                  : 'Draft — not yet shown to learners' }}
              </div>
            </div>
          </div>
        </div>

        <div class="flex gap-2" style="justify-content:flex-end;padding-bottom:2rem">
          <button class="btn btn-secondary" (click)="goBack()">Cancel</button>
          @if (isNextAudio()) {
            <button class="btn btn-ghost" (click)="skipToNext()" [disabled]="saving()">
              Skip this word →
            </button>
          }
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
  audioTab: 'record' | 'upload' = 'record';

  loading          = signal(false);
  saving           = signal(false);
  saveError        = signal('');
  allDone          = signal(false);
  isEdit           = signal(false);
  isNextAudio      = signal(false);
  wordId           = signal<string | null>(null);
  pendingAudioFile = signal<File | null>(null);
  pendingImageFile = signal<File | null>(null);

  // The currently focused text input — keyboard inserts go here
  private activeInput: HTMLInputElement | null = null;
  // Whether id_ghom was manually edited (if so, don't auto-overwrite)
  private idManuallyEdited = false;

  @ViewChild('wordInput') wordInputRef!: ElementRef<HTMLInputElement>;

  constructor(
    private wordSvc: WordService,
    public  auth:    AuthService,
    private toast:   ToastService,
    private router:  Router,
    private route:   ActivatedRoute,
  ) {}

  async ngOnInit() {
    const id        = this.route.snapshot.paramMap.get('id');
    const nextAudio = this.route.snapshot.data['nextAudio'];

    if (nextAudio) {
      this.isNextAudio.set(true);
      await this.loadNextWithoutAudio();
    } else if (id) {
      this.isEdit.set(true);
      this.wordId.set(id);
      await this.loadWord(id);
    }
  }

  // ── Keyboard & input focus ───────────────────────────────────

  setActiveInput(el: HTMLInputElement) {
    this.activeInput = el;
  }

  insertChar(char: string) {
    const activeEl = this.activeInput ?? this.wordInputRef?.nativeElement;
    if (!activeEl) return;

    const start = activeEl.selectionStart || 0;
    const end   = activeEl.selectionEnd   || 0;
    const value = activeEl.value;

    // 1. Update the DOM value directly for immediate feedback
    const newValue = value.substring(0, start) + char + value.substring(end);
    activeEl.value = newValue;

    // 2. Restore cursor position after inserted char
    const newPos = start + char.length;
    activeEl.setSelectionRange(newPos, newPos);

    // 3. Dispatch native input event so Angular ngModel picks up the change
    activeEl.dispatchEvent(new Event('input', { bubbles: true }));

    // 4. Keep focus on the input
    activeEl.focus();
  }

  // ── Auto ID generation ───────────────────────────────────────

  onWordChange(word: string) {
    // Auto-generate id_ghom only when not manually edited and not in edit mode
    if (!this.idManuallyEdited && !this.isEdit()) {
      this.draft.id_ghom = bijective.encode(word);
    }
  }

  generateId() {
    if (this.draft.word_ghomala) {
      this.draft.id_ghom = bijective.encode(this.draft.word_ghomala);
      this.idManuallyEdited = false;
      this.toast.success('ID generated from word');
    }
  }

  // ── Loaders ──────────────────────────────────────────────────

  async loadWord(id: string) {
    this.loading.set(true);
    try {
      const w = await this.wordSvc.getWordById(id);
      this.draft = wordToDraft(w);
      this.idManuallyEdited = true; // existing words keep their ID
    } catch (e: any) {
      this.toast.error('Could not load word: ' + e.message);
    } finally {
      this.loading.set(false);
    }
  }

  async loadNextWithoutAudio() {
    this.loading.set(true);
    this.pendingAudioFile.set(null);
    this.pendingImageFile.set(null);
    try {
      const w = await this.wordSvc.getNextWordWithoutAudio(this.wordId() ?? undefined);
      if (w) {
        this.isEdit.set(true);
        this.wordId.set(w.id!);
        this.draft = wordToDraft(w);
        this.idManuallyEdited = true;
        this.allDone.set(false);
      } else {
        this.allDone.set(true);
      }
    } finally {
      this.loading.set(false);
    }
  }

  async skipToNext() { await this.loadNextWithoutAudio(); }

  // ── File handlers ────────────────────────────────────────────

  onAudioFile(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.pendingAudioFile.set(file);
    this.draft.audio_ghomala = URL.createObjectURL(file);
    (e.target as HTMLInputElement).value = '';
  }

  /** Called when the AudioRecorderComponent emits a recorded File. */
  onAudioRecorded(file: File) {
    this.pendingAudioFile.set(file);
    if (this.draft.audio_ghomala?.startsWith('blob:')) {
      URL.revokeObjectURL(this.draft.audio_ghomala);
    }
    this.draft.audio_ghomala = URL.createObjectURL(file);
  }

  onImageFile(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.pendingImageFile.set(file);
    this.draft.image_url = URL.createObjectURL(file);
    (e.target as HTMLInputElement).value = '';
  }

  removeAudio() {
    this.pendingAudioFile.set(null);
    this.draft.audio_ghomala = undefined;
  }

  playAudio() {
    if (this.draft.audio_ghomala) new Audio(this.draft.audio_ghomala).play();
  }

  // ── Save ──────────────────────────────────────────────────────

  async save() {
    if (!this.draft.word_ghomala?.trim()) {
      this.toast.error("Word in Ghomala' is required");
      return;
    }

    // Auto-generate id_ghom if missing
    if (!this.draft.id_ghom) {
      this.draft.id_ghom = bijective.encode(this.draft.word_ghomala);
    }

    this.saving.set(true);
    this.saveError.set('');

    // Safety net: force saving=false after 30s so the button never locks up
    const timeout = setTimeout(() => {
      if (this.saving()) {
        this.saving.set(false);
        this.saveError.set('Save timed out after 30 seconds. Check your connection and try again.');
        console.error('[save] timed out');
      }
    }, 30_000);

    try {
      const payload: Partial<Word> = { ...this.draft };

      // ── Upload audio ──────────────────────────────────────
      if (this.pendingAudioFile()) {
        const idGhom = this.draft.id_ghom!;
        console.log('[save] uploading audio for', idGhom);
        try {
          payload.audio_ghomala = await this.wordSvc.uploadAudio(
            this.pendingAudioFile()!, idGhom
          );
          this.draft.audio_ghomala = payload.audio_ghomala;
          this.pendingAudioFile.set(null);
          console.log('[save] audio uploaded:', payload.audio_ghomala);
        } catch (audioErr: any) {
          // Audio failure is non-fatal — warn and continue saving the word
          const msg = 'Audio upload failed: ' + (audioErr.message ?? audioErr);
          console.error('[save] audio error:', msg);
          this.toast.warning(msg + ' — word will be saved without audio.');
          payload.audio_ghomala = this.draft.audio_ghomala?.startsWith('blob:')
            ? undefined
            : this.draft.audio_ghomala;
        }
      }

      // ── Upload image ──────────────────────────────────────
      if (this.pendingImageFile()) {
        const storageId = this.wordId() ?? ('tmp-' + Date.now());
        console.log('[save] uploading image for', storageId);
        try {
          payload.image_url = await this.wordSvc.uploadImage(
            this.pendingImageFile()!, storageId
          );
          this.draft.image_url = payload.image_url;
          this.pendingImageFile.set(null);
        } catch (imgErr: any) {
          const msg = 'Image upload failed: ' + (imgErr.message ?? imgErr);
          console.error('[save] image error:', msg);
          this.toast.warning(msg + ' — word will be saved without image.');
          payload.image_url = undefined;
        }
      }

      // ── Create or update ──────────────────────────────────
      if (this.isEdit() && this.wordId()) {
        console.log('[save] updating word', this.wordId());
        const updated = await this.wordSvc.updateWord(this.wordId()!, payload);
        console.log('[save] updated OK');
        this.draft = wordToDraft(updated);
        this.toast.success(`"${updated.word_ghomala}" saved`);
        if (this.isNextAudio()) setTimeout(() => this.loadNextWithoutAudio(), 900);
      } else {
        console.log('[save] creating word');
        const created = await this.wordSvc.createWord(payload);
        console.log('[save] created OK', created.id);
        this.toast.success(`"${created.word_ghomala}" created`);
        this.isEdit.set(true);
        this.wordId.set(created.id!);
        this.idManuallyEdited = true;
        this.draft = wordToDraft(created);
        this.router.navigate(['/words', created.id, 'edit'], { replaceUrl: true });
      }

    } catch (e: any) {
      const msg = e?.message || e?.error?.message || JSON.stringify(e) || 'Unknown error';
      console.error('[save] fatal error:', msg, e);
      this.saveError.set(msg);
      this.toast.error('Save failed: ' + msg);
    } finally {
      clearTimeout(timeout);
      this.saving.set(false);
    }
  }

  goBack() { this.router.navigate(['/words']); }
}
