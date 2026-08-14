import { Component, OnInit, signal, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { LiteratureService } from '../../shared/services/literature.service';
import { AuthService } from '../../shared/services/auth.service';
import { ToastService } from '../../shared/services/toast.service';
import { AudioRecorderComponent } from '../../shared/components/audio-recorder.component';
import { AUDIO_STORAGE, IAudioStorage } from '../../shared/ports/audio-storage.port';
import { Literature, LiteratureBlock, LiteratureBlockType } from '../../shared/models';

function blankLiterature(): Literature {
  return {
    id: 'lit' + Date.now(),
    type: '',
    blocks: [{ id: 'b1', type: 'paragraph' }],
  };
}

function blankBlock(type: LiteratureBlockType, idx: number): LiteratureBlock {
  return { id: 'b' + (idx + 1) + '-' + Date.now(), type };
}

@Component({
  selector: 'app-literature-form',
  standalone: true,
  imports: [CommonModule, FormsModule, AudioRecorderComponent],
  styles: [`
    .block-card {
      background: var(--bg-elevated);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      padding: 1rem;
      margin-bottom: 0.75rem;
    }
    .block-card.subtitle { border-left: 3px solid var(--amber); }
    .block-card.paragraph { border-left: 3px solid var(--border-light); }
    .block-type-badge {
      font-size: 0.65rem; text-transform: uppercase; letter-spacing: 0.08em;
      color: var(--text-muted); margin-bottom: 0.5rem; display: flex;
      align-items: center; gap: 0.5rem;
    }
    textarea.block-text { min-height: 60px; resize: vertical; }
    input.subtitle-text { font-weight: 700; font-size: 1.05rem; }
  `],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ isEdit() ? 'Edit Literature' : 'New Literature' }}</h1>
        @if (item.title_fr || item.title_gh) {
          <p class="text-muted text-sm" style="margin-top:0.25rem">
            {{ item.title_fr || item.title_gh }}
          </p>
        }
      </div>
      <div class="flex gap-2">
        <button class="btn btn-secondary" (click)="goBack()">Cancel</button>
        <button class="btn btn-primary" (click)="save()" [disabled]="saving()">
          @if (saving()) { <span class="loading-spinner"></span> }
          {{ isEdit() ? 'Save Changes' : 'Create' }}
        </button>
      </div>
    </div>

    <div class="page-content">

      <!-- Core identity -->
      <div class="card" style="margin-bottom:1.5rem">
        <div class="form-section-title">◈ Details</div>
        <div class="form-grid">
          <div class="form-group">
            <label>Type <span class="text-muted" style="font-weight:400">(category code)</span></label>
            <input [(ngModel)]="item.type" placeholder="proverbs, folktale, poetry…">
          </div>

          <div class="form-group">
            <label>Topic (Ghomala')</label>
            <input [(ngModel)]="item.topic_gh" style="font-family:var(--font-display)">
          </div>
          <div class="form-group">
            <label>Topic (Français)</label>
            <input [(ngModel)]="item.topic_fr">
          </div>
          <div class="form-group">
            <label>Topic (English)</label>
            <input [(ngModel)]="item.topic_en">
          </div>

          <div class="form-group">
            <label>Title (Ghomala')</label>
            <input [(ngModel)]="item.title_gh" style="font-family:var(--font-display)">
          </div>
          <div class="form-group">
            <label>Title (Français)</label>
            <input [(ngModel)]="item.title_fr">
          </div>
          <div class="form-group">
            <label>Title (English)</label>
            <input [(ngModel)]="item.title_en">
          </div>

          <div class="form-group">
            <label>Source (Ghomala')</label>
            <input [(ngModel)]="item.source_gh" placeholder="Author / origin">
          </div>
          <div class="form-group">
            <label>Source (Français)</label>
            <input [(ngModel)]="item.source_fr">
          </div>
          <div class="form-group">
            <label>Source (English)</label>
            <input [(ngModel)]="item.source_en">
          </div>
        </div>
      </div>

      <!-- Audio (Ghomala' only) -->
      <div class="card" style="margin-bottom:1.5rem">
        <div class="form-section-title">♫ Audio — Ghomala' only</div>

        @if (item.audio_url) {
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

        <div class="tabs" style="margin-bottom:.75rem;border-bottom:1px solid var(--border)">
          <div class="tab" [class.active]="audioTab==='record'"
               (click)="audioTab='record'" style="padding:.4rem .875rem;font-size:.8rem">
            ● Record
          </div>
          <div class="tab" [class.active]="audioTab==='upload'"
               (click)="audioTab='upload'" style="padding:.4rem .875rem;font-size:.8rem">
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
            {{ item.audio_url ? '⟳ Replace Audio' : '♫ Choose Audio File' }}
          </button>
        }
      </div>

      <!-- Text blocks -->
      <div class="card" style="margin-bottom:1.5rem">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1rem">
          <div class="form-section-title" style="margin-bottom:0">◈ Text</div>
          <div class="flex gap-2">
            <button class="btn btn-secondary btn-sm" (click)="addBlock('subtitle')">＋ Subtitle</button>
            <button class="btn btn-secondary btn-sm" (click)="addBlock('paragraph')">＋ Paragraph</button>
          </div>
        </div>

        @for (block of item.blocks; track block.id; let bi = $index) {
          <div class="block-card" [class.subtitle]="block.type==='subtitle'" [class.paragraph]="block.type==='paragraph'">
            <div class="block-type-badge">
              <span>{{ block.type === 'subtitle' ? '◆ Subtitle' : '¶ Paragraph' }} {{ bi + 1 }}</span>
              <div style="flex:1"></div>
              <button class="btn btn-ghost btn-sm" style="padding:0 6px" type="button"
                      (click)="moveBlock(bi, -1)" [disabled]="bi === 0">↑</button>
              <button class="btn btn-ghost btn-sm" style="padding:0 6px" type="button"
                      (click)="moveBlock(bi, 1)" [disabled]="bi === item.blocks.length - 1">↓</button>
              <button class="btn btn-ghost btn-sm" style="color:var(--danger);padding:0 6px" type="button"
                      (click)="removeBlock(bi)" [disabled]="item.blocks.length === 1">✕</button>
            </div>

            <div class="part-grid" style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:.625rem">
              <div>
                <div class="text-xs text-muted" style="margin-bottom:4px">Ghomala'</div>
                @if (block.type === 'subtitle') {
                  <input class="subtitle-text" [(ngModel)]="block.text_gh"
                         style="font-family:var(--font-display)" placeholder="Sous-titre…">
                } @else {
                  <textarea class="block-text" [(ngModel)]="block.text_gh"
                            style="font-family:var(--font-display)" placeholder="Ghɔmálá'…"></textarea>
                }
              </div>
              <div>
                <div class="text-xs text-muted" style="margin-bottom:4px">Français</div>
                @if (block.type === 'subtitle') {
                  <input class="subtitle-text" [(ngModel)]="block.text_fr" placeholder="Sous-titre…">
                } @else {
                  <textarea class="block-text" [(ngModel)]="block.text_fr" placeholder="Texte français…"></textarea>
                }
              </div>
              <div>
                <div class="text-xs text-muted" style="margin-bottom:4px">English</div>
                @if (block.type === 'subtitle') {
                  <input class="subtitle-text" [(ngModel)]="block.text_en" placeholder="Subtitle…">
                } @else {
                  <textarea class="block-text" [(ngModel)]="block.text_en" placeholder="English text…"></textarea>
                }
              </div>
            </div>
          </div>
        }
      </div>

      <div class="flex gap-2" style="justify-content:flex-end;padding-bottom:2rem">
        <button class="btn btn-secondary" (click)="goBack()">Cancel</button>
        <button class="btn btn-primary btn-lg" (click)="save()" [disabled]="saving()">
          @if (saving()) { <span class="loading-spinner"></span> }
          {{ isEdit() ? 'Save Changes' : 'Create' }}
        </button>
      </div>
    </div>
  `
})
export class LiteratureFormComponent implements OnInit {
  item: Literature = blankLiterature();
  isEdit  = signal(false);
  saving  = signal(false);
  loading = signal(false);

  audioTab: 'record' | 'upload' = 'record';
  pendingAudioFile = signal<File | null>(null);

  constructor(
    private litSvc: LiteratureService,
    @Inject(AUDIO_STORAGE) private audioStorage: IAudioStorage,
    public  auth:   AuthService,
    private toast:  ToastService,
    private router: Router,
    private route:  ActivatedRoute,
  ) {}

  async ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    if (id && id !== 'new') {
      this.isEdit.set(true);
      this.loading.set(true);
      try {
        const found = await this.litSvc.getOne(id);
        if (found) this.item = found;
      } catch (e: any) {
        this.toast.error('Could not load: ' + e.message);
      } finally {
        this.loading.set(false);
      }
    }
  }

  // ── Blocks ────────────────────────────────────────────────────

  addBlock(type: LiteratureBlockType) {
    this.item.blocks.push(blankBlock(type, this.item.blocks.length));
  }

  removeBlock(i: number) {
    if (this.item.blocks.length > 1) this.item.blocks.splice(i, 1);
  }

  moveBlock(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= this.item.blocks.length) return;
    [this.item.blocks[i], this.item.blocks[j]] = [this.item.blocks[j], this.item.blocks[i]];
  }

  // ── Audio ─────────────────────────────────────────────────────

  onAudioRecorded(file: File) {
    this.pendingAudioFile.set(file);
    if (this.item.audio_url?.startsWith('blob:')) URL.revokeObjectURL(this.item.audio_url);
    this.item.audio_url = URL.createObjectURL(file);
  }

  onAudioFile(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    (e.target as HTMLInputElement).value = '';
    this.pendingAudioFile.set(file);
    if (this.item.audio_url?.startsWith('blob:')) URL.revokeObjectURL(this.item.audio_url);
    this.item.audio_url = URL.createObjectURL(file);
  }

  removeAudio() {
    this.pendingAudioFile.set(null);
    this.item.audio_url = undefined;
  }

  playAudio() {
    if (this.item.audio_url) new Audio(this.item.audio_url).play();
  }

  // ── Save ──────────────────────────────────────────────────────

  async save() {
    if (!this.item.type?.trim()) {
      this.toast.error('Type is required'); return;
    }
    if (!this.item.title_gh?.trim() && !this.item.title_fr?.trim() && !this.item.title_en?.trim()) {
      this.toast.error('At least one title (any language) is required'); return;
    }

    this.saving.set(true);
    try {
      if (this.pendingAudioFile()) {
        const idToken = await this.auth.getIdToken();
        if (!idToken) throw new Error('Not signed in to Firebase — cannot upload audio.');
        this.item.audio_url = await this.audioStorage.uploadWordAudio(
          this.pendingAudioFile()!, `lit-${this.item.id}`, idToken
        );
        this.pendingAudioFile.set(null);
      }

      const saved = await this.litSvc.save(this.item);
      this.item = saved;
      this.toast.success(`"${saved.title_fr || saved.title_gh || saved.type}" saved`);
      this.router.navigate(['/literature']);
    } catch (e: any) {
      this.toast.error('Save failed: ' + e.message);
    } finally {
      this.saving.set(false);
    }
  }

  goBack() { this.router.navigate(['/literature']); }
}
