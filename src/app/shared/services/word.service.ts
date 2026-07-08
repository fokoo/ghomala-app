
import { Injectable, NgZone } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Word } from '../models';
import { expandWord, generateIdGhom, RichWordInput } from './word-expander';

export type SearchLanguage = 'all' | 'ghomala' | 'french' | 'english';

/**
 * Wraps a promise with a hard timeout. Network requests (fetch, Supabase
 * client calls) never time out on their own in the browser — if the
 * connection stalls, the await hangs forever. This forces a rejection
 * after `ms` so the UI can show a real error instead of spinning.
 */
function withTimeout<T>(promise: PromiseLike<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      console.error(`[WordService] "${label}" timed out after ${ms}ms`);
      reject(new Error(`${label} timed out after ${ms / 1000}s — check your network connection`));
    }, ms);
  });
  return Promise.race([Promise.resolve(promise), timeout]).finally(() => clearTimeout(timer));
}

@Injectable({ providedIn: 'root' })
export class WordService {

  constructor(private supa: SupabaseService, private zone: NgZone) {}

  // ── Storage shortcut ──────────────────────────────────────────
  get storage() { return this.supa.storage; }

  // ── Read ──────────────────────────────────────────────────────

  async getWords(filters?: {
    validated?: boolean;
    hasAudio?:  boolean;
    limit?:     number;
    offset?:    number;
  }): Promise<{ words: Word[]; count: number }> {
    let q = this.supa.client
      .from('words')
      .select('*', { count: 'exact' });
    if (filters?.validated !== undefined) q = q.eq('validated_bool', filters.validated);
    if (filters?.hasAudio === true)  q = q.not('audio_ghomala', 'is', null);
    if (filters?.hasAudio === false) q = q.is('audio_ghomala', null);
    const limit  = filters?.limit  ?? 25;
    const offset = filters?.offset ?? 0;
    q = q.range(offset, offset + limit - 1).order('ghomala', { ascending: true });
    const { data, error, count } = await this.zone.runOutsideAngular(() => q);
    if (error) throw error;
    return { words: (data ?? []) as Word[], count: count ?? 0 };
  }

  async getWord(id: string): Promise<Word | null> {
    const { data, error } = await this.zone.runOutsideAngular(() =>
      this.supa.client.from('words').select('*').eq('id', id).maybeSingle()
    );
    if (error) throw error;
    return data as Word | null;
  }

  async getNextWordWithoutAudio(excludeId?: string): Promise<Word | null> {
    let q = this.supa.client
      .from('words').select('*')
      .is('audio_ghomala', null)
      .order('ghomala', { ascending: true });
    if (excludeId) q = q.neq('id', excludeId);
    const { data } = await this.zone.runOutsideAngular(() => q.limit(1).maybeSingle());
    return (data as Word) ?? null;
  }

  async searchWords(query: string, language: SearchLanguage = 'all'): Promise<Word[]> {
    if (!query.trim()) return [];
    if (language === 'ghomala') {
      const { data } = await this.zone.runOutsideAngular(() =>
        this.supa.client.from('words').select('*')
          .ilike('ghomala', `%${query}%`).limit(50)
      );
      return (data ?? []) as Word[];
    }
    // french, english, all → use RPC (searches arrays)
    const { data } = await this.zone.runOutsideAngular(() =>
      this.supa.client.rpc('search_words_all', { search_term: query })
    );
    return (data ?? []) as Word[];
  }

  // ── Write ─────────────────────────────────────────────────────

  async createWord(word: Partial<Word>): Promise<Word> {
    const row = this.sanitise(word);
    console.log('[createWord] inserting:', row);

    if (!navigator.onLine) {
      throw new Error('No internet connection — please check your network.');
    }
    const { data, error } = await this.zone.runOutsideAngular(() =>
      withTimeout(
        this.supa.client.from('words').insert(row).select().single(),
        15_000,
        'Create word (database insert)',
      )
    );
    if (error) {
      console.error('[createWord] DB error:', error);
      throw error;
    }
    console.log('[createWord] OK:', data);
    return data as Word;
  }

  async updateWord(id: string, word: Partial<Word>): Promise<Word> {
    const row = this.sanitise(word);
    console.log('[updateWord]', id, 'updating:', row);
    const { data, error } = await this.zone.runOutsideAngular(() =>
      withTimeout(
        this.supa.client.from('words').update(row).eq('id', id).select().single(),
        15_000,
        'Update word (database update)',
      )
    );
    if (error) {
      console.error('[updateWord] DB error:', error);
      throw error;
    }
    console.log('[updateWord] OK:', data);
    return data as Word;
  }

  async deleteWord(id: string): Promise<void> {
    const { error } = await this.zone.runOutsideAngular(() =>
      this.supa.client.from('words').delete().eq('id', id)
    );
    if (error) throw error;
  }

  // ── Audio upload ──────────────────────────────────────────────

  async uploadAudio(file: File, idGhom: string): Promise<string> {
    if (!navigator.onLine) {
      throw new Error('No internet connection — please check your network.');
    }
    // Always store as .m4a — works on iOS + Android + all browsers
    const storagePath = `audio/${idGhom}.m4a`;
    const contentType = 'audio/mp4';
    console.log('[uploadAudio]', file.name, `(${(file.size / 1024).toFixed(0)}KB)`, '→', storagePath);
    const { error } = await this.zone.runOutsideAngular(() =>
      withTimeout(
        this.supa.storage.from('word-media').upload(storagePath, file, { upsert: true, contentType }),
        20_000,
        'Audio upload',
      )
    );
    if (error) {
      console.error('[uploadAudio] Storage error:', error);
      throw new Error('Audio upload failed: ' + error.message);
    }
    const url = this.supa.storage.from('word-media').getPublicUrl(storagePath).data.publicUrl;
    console.log('[uploadAudio] OK:', url);
    return url;
  }

  // ── Import with expansion ─────────────────────────────────────

  /**
   * Import rich records (from Firebase/Sheets) — each record is expanded
   * into multiple flat Word rows using word-expander.ts.
   * Duplicates (same id_ghom) are handled via onConflict callback.
   */
  async importWords(
    inputs: RichWordInput[],
    onConflict?: (incoming: Partial<Word>, existing: Word) => Promise<'merge' | 'replace' | 'skip' | 'stop'>,
    onProgress?: (done: number) => void,
  ): Promise<{ inserted: number; replaced: number; merged: number; skipped: number; errors: any[] }> {

    // Expand all inputs into flat rows, deduplicate within the batch
    const allRows = new Map<string, Partial<Word>>();
    for (const input of inputs) {
      for (const row of expandWord(input)) {
        const key = row.id_ghom!;
        if (!allRows.has(key)) allRows.set(key, row);
      }
    }

    const rows = Array.from(allRows.values());
    console.log(`[importWords] ${inputs.length} inputs expanded to ${rows.length} rows`);

    let inserted = 0, replaced = 0, merged = 0, skipped = 0;
    const errors: any[] = [];
    let done = 0;

    for (const row of rows) {
      try {
        // Run every DB call outside Angular zone — prevents Zone.js fetch
        // interception from causing the await to hang indefinitely
        const { data: existing } = await this.zone.runOutsideAngular(() =>
          this.supa.client
            .from('words').select('*')
            .eq('id_ghom', row.id_ghom!).maybeSingle()
        );

        if (existing) {
          const choice = onConflict
            ? await onConflict(row, existing as Word)
            : 'skip';

          if (choice === 'stop') break;

          if (choice === 'skip') { skipped++; }
          else if (choice === 'replace') {
            const { error } = await this.zone.runOutsideAngular(() =>
              this.supa.client
                .from('words').update(this.sanitise(row)).eq('id', existing.id)
            );
            if (error) throw error;
            replaced++;
          } else if (choice === 'merge') {
            const uniq = (a: string[], b: string[]) =>
              Array.from(new Set([...(a ?? []), ...(b ?? [])])).filter(Boolean);
            const { error } = await this.zone.runOutsideAngular(() =>
              this.supa.client.from('words').update({
                french:  uniq(existing.french  ?? [], (row as any).french  ?? []) || null,
                english: uniq(existing.english ?? [], (row as any).english ?? []) || null,
                audio_ghomala: existing.audio_ghomala || (row as any).audio_ghomala || null,
              }).eq('id', existing.id)
            );
            if (error) throw error;
            merged++;
          }
        } else {
          const { error } = await this.zone.runOutsideAngular(() =>
            this.supa.client.from('words').insert(this.sanitise(row))
          );
          if (error) throw error;
          inserted++;
        }
      } catch (e: any) {
        console.error('[importWords] error on', row.ghomala, ':', e.message);
        errors.push({ word: row.ghomala, message: e.message });
      }

      done++;
      // Re-enter zone for UI update so Angular detects progress signal change
      this.zone.run(() => onProgress?.(done));
    }

    return { inserted, replaced, merged, skipped, errors };
  }

  // ── Stats ─────────────────────────────────────────────────────

  async getStats(): Promise<{ total: number; validated: number; withAudio: number }> {
    const [{ count: total }, { count: validated }, { count: withAudio }] = await Promise.all([
      this.supa.client.from('words').select('*', { count: 'exact', head: true }),
      this.supa.client.from('words').select('*', { count: 'exact', head: true }).eq('validated_bool', true),
      this.supa.client.from('words').select('*', { count: 'exact', head: true }).not('audio_ghomala', 'is', null),
    ]);
    return {
      total:     total     ?? 0,
      validated: validated ?? 0,
      withAudio: withAudio ?? 0,
    };
  }

  // ── Export ────────────────────────────────────────────────────

  async exportWords(filters?: { validated?: boolean }): Promise<Word[]> {
    let q = this.supa.client.from('words').select('*').order('ghomala');
    if (filters?.validated !== undefined) q = q.eq('validated_bool', filters.validated);
    const { data, error } = await q;
    if (error) throw error;
    return (data ?? []) as Word[];
  }

  downloadJson(words: Word[], filename: string) {
    const blob = new Blob([JSON.stringify(words, null, 2)], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(a); a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // ── Sanitise ──────────────────────────────────────────────────

  private sanitise(word: Partial<Word>): any {
    const out: any = { ...word };

    // ghomala: required string
    if (out.ghomala) out.ghomala = String(out.ghomala).trim();

    // Generate id_ghom if missing
    if (!out.id_ghom && out.ghomala) out.id_ghom = generateIdGhom(out.ghomala);

    // Array fields: empty → null
    for (const k of ['french', 'english', 'class_gram'] as const) {
      if (!Array.isArray(out[k]) || out[k].length === 0) {
        out[k] = null;
      } else {
        out[k] = out[k].map((s: string) => String(s).trim()).filter(Boolean);
        if (out[k].length === 0) out[k] = null;
      }
    }

    // String fields: empty → null
    for (const k of ['audio_ghomala', 'author', 'id_ghom'] as const) {
      if (!out[k] || String(out[k]).trim() === '') out[k] = null;
    }

    // Remove undefined
    Object.keys(out).forEach(k => out[k] === undefined && delete out[k]);

    return out;
  }
}
