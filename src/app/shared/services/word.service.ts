import { Injectable, Inject } from '@angular/core';
import { WORD_REPOSITORY, IWordRepository, WordFilters } from '../ports/word-repository.port';
import { AUDIO_STORAGE, IAudioStorage } from '../ports/audio-storage.port';
import { AuthService } from './auth.service';
import { Word } from '../models';
import { expandWord, generateIdGhom, RichWordInput } from './word-expander';

export type SearchLanguage = 'all' | 'ghomala' | 'french' | 'english';

@Injectable({ providedIn: 'root' })
export class WordService {

  constructor(
    @Inject(WORD_REPOSITORY) private repo: IWordRepository,
    @Inject(AUDIO_STORAGE)   private audio: IAudioStorage,
    private authSvc: AuthService,
  ) {}

  // ── Read ──────────────────────────────────────────────────────
  getWords(filters?: WordFilters)                  { return this.repo.getWords(filters); }
  getWord(id: string)                              { return this.repo.getWord(id); }
  getNextWordWithoutAudio(excludeId?: string)      { return this.repo.getNextWordWithoutAudio(excludeId); }
  searchWords(q: string, lang: SearchLanguage = 'all') { return this.repo.searchWords(q, lang); }
  exportWords(filters?: { validated?: boolean })   { return this.repo.exportWords(filters); }
  getStats()                                       { return this.repo.getStats(); }

  // ── Write ─────────────────────────────────────────────────────
  createWord(word: Partial<Word>)                  { return this.repo.createWord(word); }
  updateWord(id: string, word: Partial<Word>)      { return this.repo.updateWord(id, word); }
  deleteWord(id: string)                           { return this.repo.deleteWord(id); }

  // ── Audio ─────────────────────────────────────────────────────

  /** Upload audio via the configured IAudioStorage adapter. */
  async uploadAudio(file: File, idGhom: string): Promise<string> {
    const idToken = await this.authSvc.getIdToken();
    if (!idToken) {
      throw new Error(
        'Firebase auth token not available. ' +
        'Make sure you are signed in and try again.'
      );
    }
    return this.audio.uploadWordAudio(file, idGhom, idToken);
  }

  /** Get the public URL for a word's audio (no upload). */
  getAudioUrl(idGhom: string): string {
    return this.audio.getWordAudioUrl(idGhom);
  }

  // ── Import ────────────────────────────────────────────────────

  async importWords(
    inputs: RichWordInput[],
    onConflict?: (inc: Partial<Word>, ex: Word) => Promise<'merge' | 'replace' | 'skip' | 'stop'>,
    onProgress?: (done: number) => void,
  ): Promise<{ inserted: number; replaced: number; merged: number; skipped: number; errors: any[] }> {
    // Expand all inputs into flat rows, deduplicate within batch
    const allRows = new Map<string, Partial<Word>>();
    for (const input of inputs) {
      for (const row of expandWord(input)) {
        if (!allRows.has(row.id_ghom!)) allRows.set(row.id_ghom!, row);
      }
    }
    const rows = Array.from(allRows.values());
    console.log(`[importWords] ${inputs.length} inputs → ${rows.length} rows`);

    // Batch existence check — ONE request per 500 rows instead of one
    // request per row. This is what makes large imports fast instead of
    // appearing to hang for minutes on a few thousand rows.
    console.log('[importWords] checking for existing words...');
    const existingMap = await this.repo.getWordsByIdGhoms(
      rows.map(r => r.id_ghom!).filter(Boolean)
    );
    console.log(`[importWords] ${existingMap.size} already exist in DB`);

    let inserted = 0, replaced = 0, merged = 0, skipped = 0;
    const errors: any[] = [];
    let done = 0;

    for (const row of rows) {
      try {
        const existing = existingMap.get(row.id_ghom!) ?? null;

        if (existing) {
          const choice = onConflict ? await onConflict(row, existing) : 'skip';
          if (choice === 'stop') break;
          if (choice === 'skip') { skipped++; }
          else if (choice === 'replace') {
            await this.repo.updateWord(existing.id!, row);
            replaced++;
          } else if (choice === 'merge') {
            const uniq = (a?: string[], b?: string[]) =>
              Array.from(new Set([...(a ?? []), ...(b ?? [])])).filter(Boolean);
            await this.repo.updateWord(existing.id!, {
              french:  uniq(existing.french,  (row as any).french)  || undefined,
              english: uniq(existing.english, (row as any).english) || undefined,
              audio_ghomala: existing.audio_ghomala || (row as any).audio_ghomala,
            });
            merged++;
          }
        } else {
          await this.repo.createWord(row);
          inserted++;
        }
      } catch (e: any) {
        console.error('[importWords] error on', (row as any).ghomala, ':', e.message);
        errors.push({ word: (row as any).ghomala, message: e.message });
      }
      done++;
      onProgress?.(done);
    }
    return { inserted, replaced, merged, skipped, errors };
  }

  // ── Export helpers ────────────────────────────────────────────

  downloadJson(words: Word[], filename: string) {
    const blob = new Blob([JSON.stringify(words, null, 2)], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(a); a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}
