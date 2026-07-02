import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { WordService } from '../../shared/services/word.service';
import { AuthService } from '../../shared/services/auth.service';
import { ToastService } from '../../shared/services/toast.service';
import { Word } from '../../shared/models';

@Component({
  selector: 'app-word-detail',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="page-header">
      <div>
        @if (word()) {
          <h1 style="font-family:var(--font-display);font-size:2rem">
            {{ word()!.ghomala }}
          </h1>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-top:0.5rem">
            @for (c of (word()!.class_gram ?? []); track c) {
              <span class="badge badge-info">{{ c }}</span>
            }
            <span class="badge" [class]="word()!.validated_bool ? 'badge-success' : 'badge-warning'">
              {{ word()!.validated_bool ? 'Validated' : 'Pending' }}
            </span>
          </div>
        } @else {
          <h1>Word</h1>
        }
      </div>
      <div class="flex gap-2">
        <button class="btn btn-secondary btn-sm" (click)="router.navigate(['/words'])">
          ← Dictionary
        </button>
        @if (auth.isEditor() && word()) {
          <a [routerLink]="['/words', word()!.id, 'edit']" class="btn btn-primary btn-sm">
            Edit Word
          </a>
        }
      </div>
    </div>

    <div class="page-content">
      @if (loading()) {
        <div class="loading-overlay"><div class="loading-spinner"></div> Loading…</div>
      } @else if (!word()) {
        <div class="card" style="text-align:center;padding:4rem">
          <div style="font-size:2rem;margin-bottom:1rem">◇</div>
          <p class="text-muted">Word not found.</p>
          <a routerLink="/words" class="btn btn-secondary" style="margin-top:1rem">
            Back to Dictionary
          </a>
        </div>
      } @else {
        <div style="display:grid;grid-template-columns:2fr 1fr;gap:1.5rem">

          <!-- Left column -->
          <div>
            <!-- Translations -->
            <div class="card" style="margin-bottom:1.5rem">
              <div class="card-title">Translations</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:1.5rem">
                <div>
                  <div style="font-size:0.7rem;text-transform:uppercase;letter-spacing:0.1em;
                               color:var(--text-muted);margin-bottom:0.5rem">French</div>
                  @if (word()!.french?.length) {
                    @for (w of word()!.french!; track w) {
                      <div style="font-size:1rem;margin-bottom:0.25rem">{{ w }}</div>
                    }
                  } @else {
                    <span class="text-muted text-sm">—</span>
                  }
                </div>
                <div>
                  <div style="font-size:0.7rem;text-transform:uppercase;letter-spacing:0.1em;
                               color:var(--text-muted);margin-bottom:0.5rem">English</div>
                  @if (word()!.english?.length) {
                    @for (w of word()!.english!; track w) {
                      <div style="font-size:1rem;margin-bottom:0.25rem">{{ w }}</div>
                    }
                  } @else {
                    <span class="text-muted text-sm">—</span>
                  }
                </div>
              </div>
            </div>
          </div>

          <!-- Right column -->
          <div>
            <!-- Audio -->
            <div class="card" style="margin-bottom:1rem">
              <div class="card-title">Audio</div>
              @if (word()!.audio_ghomala) {
                <div class="audio-player">
                  <button class="audio-play-btn" (click)="playAudio()">▶</button>
                  <span class="text-sm">Play pronunciation</span>
                </div>
              } @else {
                <span class="no-audio text-sm">No audio recording yet</span>
              }
            </div>

            <!-- Metadata -->
            <div class="card">
              <div class="card-title">Details</div>
              <dl style="display:grid;gap:0.625rem">
                @if (word()!.author) {
                  <div>
                    <dt class="text-xs text-muted">Contributor</dt>
                    <dd>{{ word()!.author }}</dd>
                  </div>
                }
                @if (word()!.id_ghom) {
                  <div>
                    <dt class="text-xs text-muted">Reference ID</dt>
                    <dd style="font-family:var(--font-mono);font-size:0.8rem">
                      {{ word()!.id_ghom }}
                    </dd>
                  </div>
                }
                <div>
                  <dt class="text-xs text-muted">Added</dt>
                  <dd class="text-sm">{{ word()!.created_at | date:'d MMM y' }}</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      }
    </div>
  `
})
export class WordDetailComponent implements OnInit {
  word    = signal<Word | null>(null);
  loading = signal(true);

  constructor(
    private wordSvc: WordService,
    public  auth:    AuthService,
    private toast:   ToastService,
    public  router:  Router,
    private route:   ActivatedRoute,
  ) {}

  async ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) { this.loading.set(false); return; }
    try {
      this.word.set(await this.wordSvc.getWord(id));
    } catch (e: any) {
      this.toast.error('Could not load word: ' + e.message);
    } finally {
      this.loading.set(false);
    }
  }

  playAudio() {
    const url = this.word()?.audio_ghomala;
    if (url) new Audio(url).play();
  }
}
