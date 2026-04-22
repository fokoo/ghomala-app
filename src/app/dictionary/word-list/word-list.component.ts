import { Component, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { WordService } from '../../shared/services/word.service';
import { AuthService } from '../../shared/services/auth.service';
import { ToastService } from '../../shared/services/toast.service';
import { ConfirmModalComponent } from '../../shared/components/confirm-modal.component';
import { Word, SearchLanguage } from '../../shared/models';

@Component({
  selector: 'app-word-list',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule, ConfirmModalComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>Dictionary</h1>
        <p class="text-muted text-sm" style="margin-top:0.25rem">
          {{ searching() ? searchResults().length + ' results' : totalCount() + ' words total' }}
        </p>
      </div>
      @if (auth.isEditor()) {
        <div class="flex gap-2">
          <a routerLink="/import-export" class="btn btn-secondary btn-sm">⇅ Import / Export</a>
          <a routerLink="/words/new" class="btn btn-primary btn-sm">＋ Add Word</a>
        </div>
      }
    </div>

    <div class="page-content">

      <!-- Search & Filters -->
      <div class="card" style="margin-bottom:1.5rem">
        <div class="flex gap-3" style="flex-wrap:wrap;align-items:flex-end">
          <div style="flex:1;min-width:240px">
            <label style="display:block;margin-bottom:0.375rem">Search</label>
            <div class="search-bar">
              <span class="search-icon">⊕</span>
              <input [(ngModel)]="searchQuery" (ngModelChange)="onSearch()"
                     placeholder="Type to search…" />
              @if (searchQuery) {
                <button class="btn btn-ghost btn-sm btn-icon" (click)="clearSearch()">✕</button>
              }
            </div>
          </div>
          <div style="min-width:160px">
            <label style="display:block;margin-bottom:0.375rem">Language</label>
            <select [(ngModel)]="searchLang" (ngModelChange)="onSearch()">
              <option value="all">All languages</option>
              <option value="ghomala">Ghomala'</option>
              <option value="french">French</option>
              <option value="english">English</option>
            </select>
          </div>
          <div style="min-width:140px">
            <label style="display:block;margin-bottom:0.375rem">Status</label>
            <select [(ngModel)]="filterValidated" (ngModelChange)="applyFilters()">
              <option value="">All</option>
              <option value="true">Validated</option>
              <option value="false">Pending</option>
            </select>
          </div>
          <div style="min-width:140px">
            <label style="display:block;margin-bottom:0.375rem">Audio</label>
            <select [(ngModel)]="filterAudio" (ngModelChange)="applyFilters()">
              <option value="">All</option>
              <option value="true">Has audio</option>
              <option value="false">Missing audio</option>
            </select>
          </div>
        </div>

        <!-- Search results dropdown -->
        @if (searching() && searchResults().length) {
          <div class="search-results" style="margin-top:0.75rem">
            @for (w of searchResults(); track w.id) {
              <div class="search-result-item">
                <a [routerLink]="['/words', w.id]" style="flex:1;min-width:0;text-decoration:none">
                  <div class="search-result-word">{{ w.word_ghomala }}</div>
                  <div class="search-result-meta truncate">
                    {{ w.words_french?.join(', ') }}
                    @if (w.words_english?.length) { · {{ w.words_english?.join(', ') }} }
                  </div>
                </a>
                <div class="flex gap-2 items-center" style="flex-shrink:0">
                  <span class="badge" [class]="w.validated_bool ? 'badge-success' : 'badge-warning'">
                    {{ w.validated_bool ? 'Valid' : 'Pending' }}
                  </span>
                  @if (w.audio_ghomala) {
                    <button class="btn btn-ghost btn-sm btn-icon"
                            (click)="playAudio(w.audio_ghomala!)" title="Play">♫</button>
                  }
                  @if (auth.isEditor()) {
                    <a [routerLink]="['/words', w.id, 'edit']" class="btn btn-ghost btn-sm">Edit</a>
                  }
                </div>
              </div>
            }
          </div>
        }
        @if (searching() && !searchResults().length && !searchLoading()) {
          <div style="margin-top:0.75rem;padding:1rem;text-align:center;
                      color:var(--text-muted);font-size:0.875rem">
            No results for "{{ searchQuery }}"
          </div>
        }
        @if (searchLoading()) {
          <div style="margin-top:0.75rem;display:flex;align-items:center;gap:0.5rem;
                      padding:0.5rem;color:var(--text-muted);font-size:0.875rem">
            <div class="loading-spinner" style="width:14px;height:14px"></div> Searching…
          </div>
        }
      </div>

      <!-- Main table (hidden while searching) -->
      @if (!searching()) {
        <div class="table-container">
          @if (loading()) {
            <div class="loading-overlay"><div class="loading-spinner"></div> Loading words…</div>
          } @else {
            <table>
              <thead>
                <tr>
                  <th>Ghomala'</th>
                  <th>Tone</th>
                  <th>French</th>
                  <th>English</th>
                  <th>Class</th>
                  <th>Author</th>
                  <th>Status</th>
                  <th>Audio</th>
                  @if (auth.isEditor()) { <th>Actions</th> }
                </tr>
              </thead>
              <tbody>
                @for (w of words(); track w.id) {
                  <tr>
                    <td>
                      <a [routerLink]="['/words', w.id]"
                         style="font-family:var(--font-display);font-size:1.05rem;
                                font-weight:600;color:var(--text-primary);text-decoration:none;
                                transition:color 0.15s"
                         (mouseover)="$any($event.target).style.color='var(--amber)'"
                         (mouseout)="$any($event.target).style.color='var(--text-primary)'">
                        {{ w.word_ghomala }}
                      </a>
                      @if (w.plural_ghomala) {
                        <div class="text-xs text-muted">pl: {{ w.plural_ghomala }}</div>
                      }
                    </td>
                    <td>
                      @if (w.tone_pattern_ghomala) {
                        <code style="font-size:0.75rem;color:var(--amber)">
                          {{ w.tone_pattern_ghomala }}
                        </code>
                      } @else { <span class="text-muted">—</span> }
                    </td>
                    <td class="text-sm">{{ w.words_french?.join(', ') | slice:0:40 }}</td>
                    <td class="text-sm text-muted">{{ w.words_english?.join(', ') | slice:0:40 }}</td>
                    <td>
                      @for (c of (w.class_gram ?? []); track c) {
                        <span class="badge badge-info" style="margin:1px">{{ c }}</span>
                      }
                    </td>
                    <td class="text-sm text-muted">{{ w.author || '—' }}</td>
                    <td>
                      <span class="badge" [class]="w.validated_bool ? 'badge-success' : 'badge-warning'">
                        {{ w.validated_bool ? 'Valid' : 'Pending' }}
                      </span>
                    </td>
                    <td>
                      @if (w.audio_ghomala) {
                        <button class="btn btn-ghost btn-sm btn-icon has-audio"
                                (click)="playAudio(w.audio_ghomala!)" title="Play">♫</button>
                      } @else {
                        <span class="no-audio text-xs">✗ Missing</span>
                      }
                    </td>
                    @if (auth.isEditor()) {
                      <td>
                        <div class="flex gap-1">
                          <a [routerLink]="['/words', w.id, 'edit']"
                             class="btn btn-ghost btn-sm">Edit</a>
                          @if (auth.isAdmin()) {
                            <button class="btn btn-danger btn-sm"
                                    (click)="promptDelete(w)">Del</button>
                          }
                        </div>
                      </td>
                    }
                  </tr>
                }
                @empty {
                  <tr>
                    <td [colSpan]="auth.isEditor() ? 9 : 8"
                        style="text-align:center;color:var(--text-muted);padding:3rem">
                      No words found matching these filters
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          }
        </div>

        <!-- Pagination -->
        @if (!loading() && totalCount() > pageSize) {
          <div class="pagination">
            <button class="page-btn" (click)="goToPage(0)" [disabled]="page()===0" title="First">«</button>
            <button class="page-btn" (click)="prevPage()" [disabled]="page()===0">‹</button>
            @for (p of pageNumbers(); track p) {
              <button class="page-btn" [class.active]="p===page()" (click)="goToPage(p)">
                {{ p + 1 }}
              </button>
            }
            <button class="page-btn" (click)="nextPage()" [disabled]="isLastPage()">›</button>
            <button class="page-btn" (click)="goToPage(lastPage())"
                    [disabled]="isLastPage()" title="Last">»</button>
            <span class="text-xs text-muted" style="margin-left:0.5rem;align-self:center">
              {{ page() * pageSize + 1 }}–{{ Math.min((page()+1)*pageSize, totalCount()) }}
              of {{ totalCount() }}
            </span>
          </div>
        }
      }
    </div>

    <!-- Delete confirmation modal -->
    <app-confirm-modal
      [visible]="showDeleteConfirm()"
      title="Delete word?"
      [message]="deleteMessage()"
      confirmLabel="Delete"
      [danger]="true"
      (confirmed)="executeDelete()"
      (cancelled)="showDeleteConfirm.set(false)"
    />
  `
})
export class WordListComponent implements OnInit {
  Math = Math;

  words         = signal<Word[]>([]);
  searchResults = signal<Word[]>([]);
  loading       = signal(true);
  searchLoading = signal(false);
  totalCount    = signal(0);
  page          = signal(0);
  pageSize      = 25;

  searchQuery     = '';
  searchLang: SearchLanguage = 'all';
  filterValidated = '';
  filterAudio     = '';

  showDeleteConfirm = signal(false);
  wordToDelete      = signal<Word | null>(null);
  deleteMessage     = computed(() =>
    `Delete "${this.wordToDelete()?.word_ghomala ?? ''}"? This cannot be undone.`
  );

  searching  = computed(() => this.searchQuery.trim().length > 0);
  lastPage   = computed(() => Math.max(0, Math.ceil(this.totalCount() / this.pageSize) - 1));
  isLastPage = computed(() => this.page() >= this.lastPage());

  private searchTimer: any;

  constructor(
    public  auth:    AuthService,
    private wordSvc: WordService,
    private toast:   ToastService,
  ) {}

  async ngOnInit() { await this.loadWords(); }

  // ── Data ────────────────────────────────────────────────────

  async loadWords() {
    this.loading.set(true);
    try {
      const filters: any = { limit: this.pageSize, offset: this.page() * this.pageSize };
      if (this.filterValidated !== '') filters.validated = this.filterValidated === 'true';
      if (this.filterAudio     !== '') filters.hasAudio  = this.filterAudio    === 'true';
      const { words, count } = await this.wordSvc.getWords(filters);
      this.words.set(words);
      this.totalCount.set(count);
    } catch (e: any) {
      this.toast.error('Failed to load words: ' + e.message);
    } finally {
      this.loading.set(false);
    }
  }

  // ── Search ───────────────────────────────────────────────────

  onSearch() {
    clearTimeout(this.searchTimer);
    if (!this.searchQuery.trim()) { this.searchResults.set([]); return; }
    this.searchLoading.set(true);
    this.searchTimer = setTimeout(async () => {
      try {
        this.searchResults.set(
          await this.wordSvc.searchWords(this.searchQuery, this.searchLang)
        );
      } catch { this.searchResults.set([]); }
      finally  { this.searchLoading.set(false); }
    }, 280);
  }

  clearSearch() {
    this.searchQuery = '';
    this.searchResults.set([]);
    this.searchLoading.set(false);
  }

  async applyFilters() { this.page.set(0); await this.loadWords(); }

  // ── Pagination ───────────────────────────────────────────────

  pageNumbers(): number[] {
    const cur = this.page();
    const total = Math.ceil(this.totalCount() / this.pageSize);
    const pages: number[] = [];
    for (let i = Math.max(0, cur - 2); i <= Math.min(total - 1, cur + 2); i++) pages.push(i);
    return pages;
  }

  async prevPage()          { if (this.page() > 0)   { this.page.update(p => p-1); await this.loadWords(); } }
  async nextPage()          { if (!this.isLastPage()) { this.page.update(p => p+1); await this.loadWords(); } }
  async goToPage(p: number) { this.page.set(p); await this.loadWords(); }

  // ── Actions ──────────────────────────────────────────────────

  playAudio(url: string) { new Audio(url).play(); }

  promptDelete(w: Word) {
    this.wordToDelete.set(w);
    this.showDeleteConfirm.set(true);
  }

  async executeDelete() {
    const w = this.wordToDelete();
    if (!w) return;
    this.showDeleteConfirm.set(false);
    try {
      await this.wordSvc.deleteWord(w.id!);
      this.toast.success(`"${w.word_ghomala}" deleted`);
      this.wordToDelete.set(null);
      await this.loadWords();
    } catch (e: any) {
      this.toast.error('Delete failed: ' + e.message);
    }
  }
}
