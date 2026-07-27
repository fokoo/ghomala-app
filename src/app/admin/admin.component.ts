import { Component, NgZone, OnInit, signal, computed } from '@angular/core';
import { getFirestore, collection, getDocs } from 'firebase/firestore';
import { getApps } from 'firebase/app';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../shared/services/auth.service';
import { WordService } from '../shared/services/word.service';
import { ChapterService } from '../shared/services/chapter.service';
import { ToastService } from '../shared/services/toast.service';
import { SupabaseService } from '../shared/services/supabase.service';
import { Profile } from '../shared/models';

type Tab = 'stats' | 'users' | 'filter';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="page-header">
      <div>
        <h1>Admin Panel</h1>
        <p class="text-muted text-sm" style="margin-top:0.25rem">
          Statistics, user management &amp; advanced filters
        </p>
      </div>
    </div>

    <div class="page-content">
      <div class="tabs">
        <div class="tab" [class.active]="tab()==='stats'" (click)="tab.set('stats')">
          Statistics
        </div>
        <div class="tab" [class.active]="tab()==='users'" (click)="switchTab('users')">
          Users
          @if (users().length) {
            <span class="badge badge-muted" style="margin-left:0.5rem">{{ users().length }}</span>
          }
        </div>
        <div class="tab" [class.active]="tab()==='filter'" (click)="switchTab('filter')">
          Word Filter
        </div>
      </div>

      <!-- ══ STATS TAB ════════════════════════════════════════ -->
      @if (tab() === 'stats') {
        @if (statsLoading()) {
          <div class="loading-overlay"><div class="loading-spinner"></div> Loading stats…</div>
        } @else {
          <div class="stats-grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr))">
            <div class="stat-card">
              <div class="stat-value">{{ stats().totalWords }}</div>
              <div class="stat-label">Total Words</div>
            </div>
            <div class="stat-card">
              <div class="stat-value" style="color:var(--success)">{{ stats().validatedWords }}</div>
              <div class="stat-label">Validated</div>
            </div>
            <div class="stat-card">
              <div class="stat-value" style="color:var(--warning)">
                {{ stats().totalWords - stats().validatedWords }}
              </div>
              <div class="stat-label">Pending</div>
            </div>
            <div class="stat-card">
              <div class="stat-value" style="color:var(--info)">{{ stats().wordsWithAudio }}</div>
              <div class="stat-label">With Audio</div>
            </div>
            <div class="stat-card">
              <div class="stat-value" style="color:var(--danger)">
                {{ stats().totalWords - stats().wordsWithAudio }}
              </div>
              <div class="stat-label">Missing Audio</div>
            </div>
            <div class="stat-card">
              <div class="stat-value">{{ stats().totalLessons }}</div>
              <div class="stat-label">Lessons</div>
            </div>
            <div class="stat-card">
              <div class="stat-value">{{ stats().totalUsers }}</div>
              <div class="stat-label">Users</div>
            </div>
          </div>

          <!-- Progress bars -->
          <div class="card" style="margin-bottom:1.5rem">
            <div class="card-title">Dictionary Health</div>
            <div style="margin-bottom:1.5rem">
              <div style="display:flex;justify-content:space-between;margin-bottom:0.375rem">
                <span class="text-sm">Validation rate</span>
                <span class="text-sm" style="color:var(--success)">{{ validationPct() }}%</span>
              </div>
              <div style="height:8px;background:var(--bg-elevated);border-radius:999px;overflow:hidden">
                <div style="height:100%;background:var(--success);border-radius:999px;transition:width 0.6s ease"
                     [style.width]="validationPct()+'%'"></div>
              </div>
            </div>
            <div>
              <div style="display:flex;justify-content:space-between;margin-bottom:0.375rem">
                <span class="text-sm">Audio coverage</span>
                <span class="text-sm" style="color:var(--amber)">{{ audioPct() }}%</span>
              </div>
              <div style="height:8px;background:var(--bg-elevated);border-radius:999px;overflow:hidden">
                <div style="height:100%;background:var(--amber);border-radius:999px;transition:width 0.6s ease"
                     [style.width]="audioPct()+'%'"></div>
              </div>
            </div>
            @if (audioPct() < 100) {
              <a routerLink="/words/next-audio" class="btn btn-secondary btn-sm"
                 style="margin-top:1rem">♫ Start recording →</a>
            }
          </div>

          <!-- Author breakdown -->
          @if (authorBreakdown().length) {
            <div class="card">
              <div class="card-title">Words by Contributor</div>
              <div class="table-container">
                <table>
                  <thead>
                    <tr>
                      <th>Author</th>
                      <th style="text-align:right">Words</th>
                      <th style="text-align:right">Validated</th>
                      <th>Progress</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (a of authorBreakdown(); track a.author) {
                      <tr>
                        <td>{{ a.author || '(no author)' }}</td>
                        <td style="text-align:right;font-weight:600">{{ a.count }}</td>
                        <td style="text-align:right;color:var(--success)">{{ a.validated }}</td>
                        <td style="min-width:140px">
                          <div style="display:flex;align-items:center;gap:0.5rem">
                            <div style="flex:1;height:5px;background:var(--bg-elevated);
                                        border-radius:999px;overflow:hidden">
                              <div style="height:100%;background:var(--success);border-radius:999px"
                                   [style.width]="(a.validated / a.count * 100)+'%'"></div>
                            </div>
                            <span class="text-xs text-muted">
                              {{ (a.validated / a.count * 100).toFixed(0) }}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          }
        }
      }

      <!-- ══ USERS TAB ════════════════════════════════════════ -->
      @if (tab() === 'users') {
        @if (usersLoading()) {
          <div class="loading-overlay"><div class="loading-spinner"></div> Loading users…</div>
        } @else {
          <div class="card">
            <div class="card-title" style="display:flex;justify-content:space-between">
              <span>All Users</span>
              <span class="badge badge-muted">{{ users().length }}</span>
            </div>
            <div class="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Email</th>
                    <th>Name</th>
                    <th>Role</th>
                    <th>Joined</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  @for (u of users(); track u.id) {
                    <tr>
                      <td>
                        <div class="flex items-center gap-2">
                          <div class="user-avatar" style="width:28px;height:28px;font-size:0.65rem">
                            {{ u.email.slice(0,2).toUpperCase() }}
                          </div>
                          {{ u.email }}
                        </div>
                      </td>
                      <td class="text-muted text-sm">{{ u.full_name || '—' }}</td>
                      <td>
                        <select
                          [ngModel]="u.role"
                          (ngModelChange)="updateRole(u, $event)"
                          [disabled]="u.id === auth.currentUser()?.id"
                          style="width:auto;padding:0.2rem 0.5rem;font-size:0.8rem;min-width:90px"
                        >
                          <option value="viewer">Viewer</option>
                          <option value="editor">Editor</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td class="text-sm text-muted">{{ u.created_at | date:'d MMM y' }}</td>
                      <td>
                        @if (u.id === auth.currentUser()?.id) {
                          <span class="badge badge-info">You</span>
                        }
                      </td>
                    </tr>
                  }
                  @empty {
                    <tr>
                      <td colspan="5"
                          style="text-align:center;color:var(--text-muted);padding:2.5rem">
                        No users found
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        }
      }

      <!-- ══ FILTER TAB ════════════════════════════════════════ -->
      @if (tab() === 'filter') {
        <div class="card" style="max-width:640px;margin-bottom:1.5rem">
          <div class="card-title">Filter Words</div>
          <div class="form-grid">
            <div class="form-group">
              <label>Status</label>
              <select [(ngModel)]="fValidated" (ngModelChange)="onFilterChange()">
                <option value="">All statuses</option>
                <option value="true">Validated</option>
                <option value="false">Pending</option>
              </select>
            </div>
            <div class="form-group">
              <label>Audio</label>
              <select [(ngModel)]="fAudio" (ngModelChange)="onFilterChange()">
                <option value="">All</option>
                <option value="true">Has audio</option>
                <option value="false">Missing audio</option>
              </select>
            </div>
            <div class="form-group">
              <label>Author</label>
              <input [(ngModel)]="fAuthor" (ngModelChange)="onFilterChange()"
                     placeholder="Filter by contributor name">
            </div>
            <div class="form-group" style="align-self:flex-end">
              <button class="btn btn-secondary btn-sm" (click)="clearFilters()">Clear filters</button>
            </div>
          </div>
        </div>

        @if (filterLoading()) {
          <div class="loading-overlay"><div class="loading-spinner"></div></div>
        } @else if (filteredWords().length) {
          <div style="display:flex;align-items:center;justify-content:space-between;
                      margin-bottom:0.75rem">
            <span class="text-sm text-muted">
              {{ filteredWords().length }} result{{ filteredWords().length !== 1 ? 's' : '' }}
              @if (filteredWords().length === 200) { (showing first 200) }
            </span>
          </div>

          <div class="table-container">
            <table>
              <thead>
                <tr>
                  <th>Ghomala'</th>
                  <th>French</th>
                  <th>Author</th>
                  <th>Status</th>
                  <th>Audio</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (w of filteredWords(); track w['id']) {
                  <tr>
                    <td style="font-family:var(--font-display);font-weight:600">
                      {{ w['ghomala'] }}
                    </td>
                    <td class="text-sm text-muted">
                      {{ w['french']?.join(', ') | slice:0:30 }}
                    </td>
                    <td class="text-sm text-muted">{{ w['author'] || '—' }}</td>
                    <td>
                      <!-- Inline toggle validated -->
                      <button
                        class="badge"
                        [class]="w['validated_bool'] ? 'badge-success' : 'badge-warning'"
                        (click)="toggleValidated(w)"
                        style="cursor:pointer;background:none"
                        title="Click to toggle"
                      >
                        {{ w['validated_bool'] ? '✓ Valid' : '○ Pending' }}
                      </button>
                    </td>
                    <td>
                      @if (w['audio_ghomala']) {
                        <span class="has-audio" title="Has audio">♫</span>
                      } @else {
                        <span class="no-audio" title="Missing audio">✗</span>
                      }
                    </td>
                    <td>
                      <a [routerLink]="['/words', w['id'], 'edit']"
                         class="btn btn-ghost btn-sm">Edit</a>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else if (!filterLoading()) {
          <div style="text-align:center;color:var(--text-muted);padding:3rem">
            No words match these filters
          </div>
        }
      }
    </div>
  `
})
export class AdminComponent implements OnInit {
  tab = signal<Tab>('stats');

  // Stats
  statsLoading = signal(true);
  stats = signal({ totalWords: 0, validatedWords: 0, wordsWithAudio: 0, totalLessons: 0, totalUsers: 0 });
  authorBreakdown = signal<{ author: string; count: number; validated: number }[]>([]);

  // Users
  usersLoading = signal(false);
  usersLoaded  = false;
  users = signal<Profile[]>([]);

  // Filter
  filterLoading = signal(false);
  filteredWords = signal<any[]>([]);
  fValidated = '';
  fAudio     = '';
  fAuthor    = '';
  private filterTimer: any;

  constructor(
    public  auth: AuthService,
    private wordSvc: WordService,
    private chapterSvc: ChapterService,
    private toast: ToastService,
    private supa: SupabaseService,
  ) {}

  async ngOnInit() {
    await this.loadStats();
  }

  // ── Tab switching ──────────────────────────────────────────

  switchTab(t: Tab) {
    this.tab.set(t);
    if (t === 'users'  && !this.usersLoaded) this.loadUsers();
    if (t === 'filter' && !this.filteredWords().length) this.runFilter();
  }

  // ── Stats ──────────────────────────────────────────────────

  async loadStats() {
    this.statsLoading.set(true);
    try {
      const [ws, ls, uc] = await Promise.all([
        this.wordSvc.getStats(),
        this.chapterSvc.getChapters().then(chs => ({ total: this.chapterSvc.totalLessons(chs) })),
        Promise.resolve({ count: 0, error: null }), // user count via Firestore separately
      ]);
      this.stats.set({
        totalWords:     ws.total,
        validatedWords: ws.validated,
        wordsWithAudio: ws.withAudio,
        totalLessons:   ls.total,
        totalUsers:     uc.count ?? 0,
      });
      await this.loadAuthorBreakdown();
    } finally {
      this.statsLoading.set(false);
    }
  }

  async loadAuthorBreakdown() {
    const { data } = await this.zone.runOutsideAngular(() =>
      this.supa.client.from('words').select('author, validated_bool')
    );
    if (!data) return;
    const map: Record<string, { count: number; validated: number }> = {};
    for (const row of data) {
      const a = row.author || '';
      if (!map[a]) map[a] = { count: 0, validated: 0 };
      map[a].count++;
      if (row.validated_bool) map[a].validated++;
    }
    this.authorBreakdown.set(
      Object.entries(map)
        .map(([author, v]) => ({ author, ...v }))
        .sort((a, b) => b.count - a.count)
    );
  }

  validationPct = computed(() => {
    const s = this.stats();
    return s.totalWords ? Math.round(s.validatedWords / s.totalWords * 100) : 0;
  });
  audioPct = computed(() => {
    const s = this.stats();
    return s.totalWords ? Math.round(s.wordsWithAudio / s.totalWords * 100) : 0;
  });

  // ── Users ──────────────────────────────────────────────────

  async loadUsers() {
    this.usersLoading.set(true);
    try {
      const db   = getFirestore(getApps()[0]);
      const snap = await this.zone.runOutsideAngular(() =>
        getDocs(collection(db, 'ghomala_users'))
      );
      const users = snap.docs.map(d => ({
        id:        d.id,
        email:     d.data()['email']     ?? '',
        role:      d.data()['role']      ?? 'viewer',
        full_name: d.data()['full_name'] ?? '',
        created_at: d.data()['created_at'] ?? '',
      } as Profile));
      this.users.set(users);
      this.usersLoaded = true;
    } finally {
      this.usersLoading.set(false);
    }
  }

  async updateRole(user: Profile, role: string) {
    try {
      await this.auth.updateUserRole(user.id, role);
      this.users.update(us => us.map(u => u.id === user.id ? { ...u, role: role as any } : u));
      this.toast.success(`${user.email} is now ${role}`);
    } catch (e: any) {
      this.toast.error('Failed to update role: ' + e.message);
    }
  }

  // ── Filter ─────────────────────────────────────────────────

  onFilterChange() {
    clearTimeout(this.filterTimer);
    this.filterTimer = setTimeout(() => this.runFilter(), 400);
  }

  clearFilters() {
    this.fValidated = '';
    this.fAudio     = '';
    this.fAuthor    = '';
    this.runFilter();
  }

  async runFilter() {
    this.filterLoading.set(true);
    try {
      let q = this.supa.client
        .from('words')
        .select('id, ghomala, french, author, validated_bool, audio_ghomala')
        .limit(200);
      if (this.fValidated !== '') q = q.eq('validated_bool', this.fValidated === 'true');
      if (this.fAudio === 'true')  q = q.not('audio_ghomala', 'is', null).neq('audio_ghomala', '');
      if (this.fAudio === 'false') q = q.or('audio_ghomala.is.null,audio_ghomala.eq.');
      if (this.fAuthor) q = q.ilike('author', `%${this.fAuthor}%`);
      q = q.order('ghomala');
      const { data } = await this.zone.runOutsideAngular(() => q);
      this.filteredWords.set(data ?? []);
    } finally {
      this.filterLoading.set(false);
    }
  }

  async toggleValidated(word: any) {
    const next = !word.validated_bool;
    try {
      await this.zone.runOutsideAngular(() =>
        this.supa.client.from('words').update({ validated_bool: next }).eq('id', word.id)
      );
      this.filteredWords.update(ws =>
        ws.map(w => w.id === word.id ? { ...w, validated_bool: next } : w)
      );
      this.toast.success(next ? `"${word.ghomala}" validated` : `"${word.ghomala}" set to pending`);
    } catch (e: any) {
      this.toast.error('Update failed: ' + e.message);
    }
  }
}
