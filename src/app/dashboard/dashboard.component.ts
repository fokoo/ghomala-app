import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { WordService } from '../shared/services/word.service';
import { ToastService } from '../shared/services/toast.service';
import { ChapterService } from '../shared/services/chapter.service';
import { AuthService } from '../shared/services/auth.service';
import { SupabaseService } from '../shared/services/supabase.service';
import { Word } from '../shared/models';

interface Stats {
  totalWords: number;
  validatedWords: number;
  pendingWords: number;
  wordsWithAudio: number;
  wordsWithoutAudio: number;
  totalLessons: number;
  totalUsers: number;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="page-header">
      <div>
        <h1>Dashboard</h1>
        <p class="text-muted text-sm" style="margin-top:0.25rem">Welcome back — here's what's happening</p>
      </div>
      <div class="flex gap-2">
        @if (auth.isEditor()) {
          <a routerLink="/words/next-audio" class="btn btn-secondary btn-sm">♫ Record next audio</a>
          <a routerLink="/words/new" class="btn btn-primary btn-sm">＋ Add word</a>
        }
      </div>
    </div>

    <div class="page-content">
      <!-- Stats -->
      @if (loading()) {
        <div class="loading-overlay"><div class="loading-spinner"></div> Loading stats…</div>
      } @else {
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-value">{{ stats().totalWords }}</div>
            <div class="stat-label">Total Words</div>
          </div>
          <div class="stat-card">
            <div class="stat-value" style="color:var(--success)">{{ stats().validatedWords }}</div>
            <div class="stat-label">Validated</div>
          </div>
          <div class="stat-card">
            <div class="stat-value" style="color:var(--warning)">{{ stats().pendingWords }}</div>
            <div class="stat-label">Pending Review</div>
          </div>
          <div class="stat-card">
            <div class="stat-value" style="color:var(--info)">{{ stats().wordsWithAudio }}</div>
            <div class="stat-label">With Audio</div>
          </div>
          <div class="stat-card">
            <div class="stat-value" style="color:var(--danger)">{{ stats().wordsWithoutAudio }}</div>
            <div class="stat-label">Missing Audio</div>
          </div>
          <div class="stat-card">
            <div class="stat-value">{{ stats().totalLessons }}</div>
            <div class="stat-label">Lessons</div>
          </div>
        </div>

        <!-- Progress bar -->
        <div class="card" style="margin-bottom:1.5rem">
          <div class="card-title">Audio Coverage</div>
          <div style="margin-bottom:0.5rem;display:flex;justify-content:space-between;font-size:0.8rem;color:var(--text-muted)">
            <span>{{ stats().wordsWithAudio }} / {{ stats().totalWords }} words have audio</span>
            <span>{{ audioPct() }}%</span>
          </div>
          <div style="height:8px;background:var(--bg-elevated);border-radius:999px;overflow:hidden">
            <div style="height:100%;background:var(--amber);border-radius:999px;transition:width 0.6s ease"
                 [style.width]="audioPct() + '%'"></div>
          </div>
          @if (auth.isEditor()) {
            <a routerLink="/words/next-audio" class="btn btn-secondary btn-sm" style="margin-top:1rem">
              ♫ Add missing audio →
            </a>
          }
        </div>

        <!-- Quick Actions -->
        @if (auth.isEditor()) {
          <div class="card" style="margin-bottom:1.5rem">
            <div class="card-title">Quick Actions</div>
            <div class="flex gap-2" style="flex-wrap:wrap">
              <a routerLink="/words/new" class="btn btn-primary">＋ New Word</a>
              <a routerLink="/lessons/new" class="btn btn-secondary">＋ New Lesson</a>
              <a routerLink="/import-export" class="btn btn-secondary">⇅ Import / Export</a>
              <a routerLink="/words" [queryParams]="{validated: 'false'}" class="btn btn-secondary">
                ◈ Review Pending
              </a>
            </div>
          </div>
        }

        <!-- Recent Words -->
        <div class="card">
          <div class="card-title" style="display:flex;align-items:center;justify-content:space-between">
            <span>Recently Added Words</span>
            <a routerLink="/words" class="btn btn-ghost btn-sm">View all →</a>
          </div>
          <div class="table-container">
            <table>
              <thead>
                <tr>
                  <th>Ghomala'</th>
                  <th>French</th>
                  <th>English</th>
                  <th>Class</th>
                  <th>Status</th>
                  <th>Audio</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (w of recentWords(); track w.id) {
                  <tr>
                    <td><strong style="font-family:var(--font-display)">{{ w.word_ghomala }}</strong></td>
                    <td class="text-muted">{{ w.words_french?.join(', ') | slice:0:30 }}</td>
                    <td class="text-muted">{{ w.words_english?.join(', ') | slice:0:30 }}</td>
                    <td>
                      @for (c of (w.class_gram || []); track c) {
                        <span class="badge badge-info" style="margin-right:2px">{{ c }}</span>
                      }
                    </td>
                    <td>
                      <span class="badge" [class]="w.validated_bool ? 'badge-success' : 'badge-warning'">
                        {{ w.validated_bool ? 'Valid' : 'Pending' }}
                      </span>
                    </td>
                    <td>
                      @if (w.audio_ghomala) {
                        <span class="has-audio">♫ Yes</span>
                      } @else {
                        <span class="no-audio">✗ No</span>
                      }
                    </td>
                    <td>
                      @if (auth.isEditor()) {
                        <a [routerLink]="['/words', w.id, 'edit']" class="btn btn-ghost btn-sm">Edit</a>
                      }
                    </td>
                  </tr>
                }
                @empty {
                  <tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:2rem">No words yet</td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    </div>
  `
})
export class DashboardComponent implements OnInit {
  loading = signal(true);
  stats = signal<Stats>({ totalWords: 0, validatedWords: 0, pendingWords: 0, wordsWithAudio: 0, wordsWithoutAudio: 0, totalLessons: 0, totalUsers: 0 });
  recentWords = signal<Word[]>([]);

  constructor(
    public auth: AuthService,
    private wordSvc: WordService,
    private chapterSvc: ChapterService,
    private supa: SupabaseService,
    private toast: ToastService
  ) {}

  async ngOnInit() {
    try {
      const [wordStats, chapters, recent, users] = await Promise.all([
        this.wordSvc.getStats(),
        this.chapterSvc.getChapters(),
        this.wordSvc.getWords({ limit: 8 }),
        this.supa.client.from('profiles').select('*', { count: 'exact', head: true }),
      ]);

      this.stats.set({
        totalWords: wordStats.total,
        validatedWords: wordStats.validated,
        pendingWords: wordStats.total - wordStats.validated,
        wordsWithAudio: wordStats.withAudio,
        wordsWithoutAudio: wordStats.total - wordStats.withAudio,
        totalLessons: this.chapterSvc.totalLessons(chapters),
        totalUsers: users.count || 0,
      });
      this.recentWords.set(recent.words);
    } finally {
      this.loading.set(false);
    }
  }

  audioPct(): number {
    const s = this.stats();
    if (!s.totalWords) return 0;
    return Math.round((s.wordsWithAudio / s.totalWords) * 100);
  }
}
