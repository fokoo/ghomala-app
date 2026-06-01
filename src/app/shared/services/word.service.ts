import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Word, SearchLanguage } from '../models';

@Injectable({ providedIn: 'root' })
export class WordService {
  constructor(private supa: SupabaseService) {}

  async getWords(filters?: {
    validated?: boolean;
    hasAudio?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<{ words: Word[]; count: number }> {
    let q = this.supa.client
      .from('words')
      .select('*', { count: 'exact' });
    if (filters?.validated !== undefined) q = q.eq('validated_bool', filters.validated);
    if (filters?.hasAudio === true)  q = q.not('audio_ghomala', 'is', null).neq('audio_ghomala', '');
    if (filters?.hasAudio === false) q = q.or('audio_ghomala.is.null,audio_ghomala.eq.');
    const limit  = filters?.limit  ?? 25;
    const offset = filters?.offset ?? 0;
    q = q.range(offset, offset + limit - 1).order('word_ghomala', { ascending: true });
    const { data, error, count } = await q;
    if (error) throw error;
    return { words: (data ?? []) as Word[], count: count ?? 0 };
  }

  async getWordById(id: string): Promise<Word> {
    const { data, error } = await this.supa.client.from('words').select('*').eq('id', id).single();
    if (error) throw error;
    return data as Word;
  }

  async getNextWordWithoutAudio(excludeId?: string): Promise<Word | null> {
    let q = this.supa.client
      .from('words')
      .select('*')
      .or('audio_ghomala.is.null,audio_ghomala.eq.')
      .order('word_ghomala', { ascending: true });
    // Exclude the word currently being viewed so Skip always advances
    if (excludeId) q = q.neq('id', excludeId);
    const { data } = await q.limit(1).maybeSingle();
    return (data as Word) ?? null;
  }

  async searchWords(query: string, language: SearchLanguage = 'all'): Promise<Word[]> {
    if (!query.trim()) return [];

    // All languages: use the server-side RPC that searches across all fields
    if (language === 'all') return this.searchWordsAll(query);

    // Ghomala' — search word_ghomala directly
    if (language === 'ghomala') {
      const { data } = await this.supa.client
        .from('words').select('*')
        .ilike('word_ghomala', `%${query}%`)
        .limit(25);
      return (data ?? []) as Word[];
    }

    // French — search inside the words_french array using the RPC (ilike on arrays)
    if (language === 'french') {
      const { data } = await this.supa.client.rpc('search_words_all', { search_term: query });
      return (data ?? []) as Word[];
    }

    // English — same RPC covers words_english
    if (language === 'english') {
      const { data } = await this.supa.client.rpc('search_words_all', { search_term: query });
      return (data ?? []) as Word[];
    }
    return [];
  }

  async searchWordsAll(query: string): Promise<Word[]> {
    if (!query.trim()) return [];
    const { data, error } = await this.supa.client.rpc('search_words_all', { search_term: query });
    if (!error && data?.length) return data as Word[];
    // Fallback: Ghomala only
    const { data: fallback } = await this.supa.client
      .from('words').select('*').ilike('word_ghomala', `%${query}%`).limit(20);
    return (fallback ?? []) as Word[];
  }

  async createWord(word: Partial<Word>): Promise<Word> {
    const { data, error } = await this.supa.client
      .from('words').insert(this.sanitise(word)).select().single();
    if (error) {
      console.error('[word] createWord error:', error.code, error.message, error.details);
      throw error;
    }
    return data as Word;
  }

  async updateWord(id: string, word: Partial<Word>): Promise<Word> {
    const { data, error } = await this.supa.client.from('words').update(this.sanitise(word)).eq('id', id).select().single();
    if (error) throw error;
    return data as Word;
  }

  async deleteWord(id: string): Promise<void> {
    const { error } = await this.supa.client.from('words').delete().eq('id', id);
    if (error) throw error;
  }

  async uploadAudio(file: File, idGhom: string): Promise<string> {
    // Derive extension from file.name; fall back to MIME type mapping.
    // Never rely on file.type alone — it can be empty or wrong for recorded audio.
    const extFromName = file.name.split('.').pop()?.toLowerCase();
    const mimeToExt: Record<string, string> = {
      'audio/webm':  'webm',
      'audio/ogg':   'ogg',
      'audio/mp4':   'm4a',
      'audio/mpeg':  'mp3',
      'audio/aac':   'aac',
      'audio/wav':   'wav',
      'audio/x-wav': 'wav',
    };
    const ext = (extFromName && extFromName.length <= 4 && extFromName !== 'undefined')
      ? extFromName
      : (mimeToExt[file.type] ?? 'webm');

    // Derive content-type from extension — more reliable than file.type
    const extToMime: Record<string, string> = {
      'webm': 'audio/webm',
      'ogg':  'audio/ogg',
      'm4a':  'audio/mp4',
      'mp3':  'audio/mpeg',
      'aac':  'audio/aac',
      'wav':  'audio/wav',
    };
    const contentType = extToMime[ext] ?? 'audio/webm';

    const storagePath = `audio/${idGhom}.${ext}`;
    console.log('[uploadAudio] uploading', file.name, '→', storagePath, contentType);

    const { error } = await this.supa.storage
      .from('word-media')
      .upload(storagePath, file, { upsert: true, contentType });

    if (error) {
      console.error('[uploadAudio] error:', error.message);
      throw new Error('Audio upload failed: ' + error.message);
    }
    const url = this.supa.storage.from('word-media').getPublicUrl(storagePath).data.publicUrl;
    console.log('[uploadAudio] success:', url);
    return url;
  }

  async uploadImage(file: File, wordId: string): Promise<string> {
    const ext = file.name.split('.').pop() ?? 'jpg';
    const path = `images/${wordId}.${ext}`;
    const { error } = await this.supa.storage.from('word-media').upload(path, file, { upsert: true, contentType: file.type });
    if (error) throw error;
    return this.supa.storage.from('word-media').getPublicUrl(path).data.publicUrl;
  }

  /**
   * Scan incoming words for conflicts (same word_ghomala already in DB).
   * Returns: { toInsert, conflicts }
   * conflicts = { incoming, existing } pairs for the caller to resolve.
   */
  async detectImportConflicts(words: Partial<Word>[]): Promise<{
    toInsert: Partial<Word>[];
    conflicts: { incoming: Partial<Word>; existing: Word }[];
  }> {
    const toInsert: Partial<Word>[] = [];
    const conflicts: { incoming: Partial<Word>; existing: Word }[] = [];

    for (const word of words.map(w => this.sanitise(w))) {
      const ghomala = (word as any).word_ghomala?.trim();
      if (!ghomala) continue;
      const { data } = await this.supa.client
        .from('words')
        .select('*')
        .eq('word_ghomala', ghomala)
        .maybeSingle();
      if (data) conflicts.push({ incoming: word, existing: data as Word });
      else toInsert.push(word);
    }
    return { toInsert, conflicts };
  }

  /** Insert words that have no conflict. */
  async insertWords(words: Partial<Word>[]): Promise<{ inserted: number; errors: any[] }> {
    const errors: any[] = [];
    let inserted = 0;
    const CHUNK = 25;
    for (let i = 0; i < words.length; i += CHUNK) {
      const chunk = words.slice(i, i + CHUNK).map(w => this.sanitise(w));
      const { data, error } = await this.supa.client.from('words').insert(chunk).select();
      if (error) { errors.push({ index: i, message: error.message }); }
      else inserted += data?.length ?? 0;
    }
    return { inserted, errors };
  }

  /** Merge incoming word INTO existing: union translations, add to synonyms. */
  async mergeWord(existing: Word, incoming: Partial<Word>): Promise<void> {
    const union = (a: string[] = [], b: string[] = []) =>
      Array.from(new Set([...a, ...b])).filter(Boolean);
    const { error } = await this.supa.client
      .from('words')
      .update({
        synonyms:      union(existing.synonyms, [...(incoming.synonyms ?? []), incoming.word_ghomala!]),
        words_french:  union(existing.words_french,  incoming.words_french),
        words_english: union(existing.words_english, incoming.words_english),
        class_gram:    union(existing.class_gram,    incoming.class_gram),
        examples_ghomala: union(existing.examples_ghomala, incoming.examples_ghomala),
        examples_french:  union(existing.examples_french,  incoming.examples_french),
        examples_english: union(existing.examples_english, incoming.examples_english),
      })
      .eq('id', existing.id!);
    if (error) throw error;
  }

  /** Replace existing word with incoming. */
  async replaceWord(existing: Word, incoming: Partial<Word>): Promise<void> {
    const { error } = await this.supa.client
      .from('words')
      .update(this.sanitise(incoming))
      .eq('id', existing.id!);
    if (error) throw error;
  }

  /** Delete a word by id. */
  async deleteWordById(id: string): Promise<void> {
    const { error } = await this.supa.client.from('words').delete().eq('id', id);
    if (error) throw error;
  }

  /**
   * Import words with interactive conflict resolution.
   * onConflict callback is called for each duplicate word_ghomala.
   * It receives the incoming + existing word and returns a choice:
   *   'merge'   → merge translations/synonyms into existing row
   *   'replace' → overwrite existing row with incoming data
   *   'skip'    → leave existing unchanged, discard incoming
   *   'stop'    → abort the rest of the import immediately
   */
  async importWords(
    words: Partial<Word>[],
    onConflict?: (
      incoming: Partial<Word>,
      existing: Word,
    ) => Promise<'merge' | 'replace' | 'skip' | 'stop'>,
    onProgress?: (done: number) => void,
  ): Promise<{ inserted: number; replaced: number; merged: number; skipped: number; errors: any[] }> {
    const errors: any[] = [];
    let inserted = 0, replaced = 0, merged = 0, skipped = 0;

    for (const raw of words) {
      const word    = this.sanitise(raw);
      const ghomala = (word as any).word_ghomala?.trim();
      if (!ghomala) continue;

      // Generate id_ghom if missing
      if (!(word as any).id_ghom) {
        (word as any).id_ghom = this.generateIdGhom(ghomala);
      }

      try {
        // Check for existing word with same word_ghomala
        const { data: existing } = await this.supa.client
          .from('words')
          .select('*')
          .eq('word_ghomala', ghomala)
          .maybeSingle();

        if (existing) {
          const choice = onConflict
            ? await onConflict(word as Partial<Word>, existing as Word)
            : 'skip';

          if (choice === 'stop') break;

          if (choice === 'skip') {
            skipped++;
            continue;
          }

          if (choice === 'replace') {
            const { error } = await this.supa.client
              .from('words')
              .update({ ...word, id_ghom: existing.id_ghom ?? (word as any).id_ghom })
              .eq('id', existing.id);
            if (error) throw error;
            replaced++;
            continue;
          }

          if (choice === 'merge') {
            const uniq = (a: string[], b: string[]) =>
              Array.from(new Set([...(a ?? []), ...(b ?? [])])).filter(Boolean);
            const { error } = await this.supa.client
              .from('words')
              .update({
                words_french:  uniq(existing.words_french  ?? [], (word as any).words_french  ?? []),
                words_english: uniq(existing.words_english ?? [], (word as any).words_english ?? []),
                synonyms:      uniq(existing.synonyms      ?? [], (word as any).synonyms      ?? []),
                class_gram:    uniq(existing.class_gram    ?? [], (word as any).class_gram    ?? []),
                audio_ghomala: existing.audio_ghomala || (word as any).audio_ghomala || null,
              })
              .eq('id', existing.id);
            if (error) throw error;
            merged++;
            continue;
          }
        }

        // No conflict — plain insert
        const { error } = await this.supa.client.from('words').insert(word);
        if (error) throw error;
        inserted++;
      } catch (e: any) {
        console.error('[importWords] error on', ghomala, ':', e.message);
        errors.push({ word: ghomala, message: e.message });
      }

      // Report progress after every word
      onProgress?.(inserted + replaced + merged + skipped + errors.length);
    }

    return { inserted, replaced, merged, skipped, errors };
  }

  /** Generate a bijective-style id_ghom from word_ghomala. */
  private generateIdGhom(word: string): string {
    // Normalise then encode as base62
    const norm = word
      .trim()
      .toLowerCase()
      .replace(/\u01DD/g, '\u0259')   // ǝ → ə
      .replace(/[\u2019\u02BC]/g, "'") // apostrophe variants
      .normalize('NFC');
    // Simple hash fallback if full bijective encoder not available here
    let h = 0n;
    for (const ch of norm) {
      h = (h * 31n + BigInt(ch.codePointAt(0) ?? 0)) % (2n ** 48n);
    }
    const base62 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let id = '';
    let n = h;
    while (n > 0n) { id = base62[Number(n % 62n)] + id; n /= 62n; }
    return id || '0';
  }


  async exportWords(filters?: { validated?: boolean }): Promise<Word[]> {
    let q = this.supa.client.from('words').select('*').order('word_ghomala');
    if (filters?.validated !== undefined) q = q.eq('validated_bool', filters.validated);
    const { data, error } = await q;
    if (error) throw error;
    return (data ?? []) as Word[];
  }

  downloadJson(words: Word[], filename = 'words-export.json'): void {
    const blob = new Blob([JSON.stringify(words, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async getStats(): Promise<{ total: number; validated: number; withAudio: number }> {
    const [t, v, a] = await Promise.all([
      this.supa.client.from('words').select('*', { count: 'exact', head: true }),
      this.supa.client.from('words').select('*', { count: 'exact', head: true }).eq('validated_bool', true),
      this.supa.client.from('words').select('*', { count: 'exact', head: true })
        .not('audio_ghomala', 'is', null).neq('audio_ghomala', ''),
    ]);
    return { total: t.count ?? 0, validated: v.count ?? 0, withAudio: a.count ?? 0 };
  }

  private sanitise(word: Partial<Word>): Partial<Word> {
    const ARRAY_FIELDS: (keyof Word)[] = [
      'others_form_ghomala', 'synonyms', 'antonyms',
      'words_french', 'words_english',
      'examples_ghomala', 'examples_french', 'examples_english', 'class_gram',
    ];
    const STRING_FIELDS: (keyof Word)[] = [
      'word_ghomala', 'plural_ghomala', 'tone_pattern_ghomala',
      'variants_ghomala', 'author', 'audio_ghomala',
      'image_url', 'id_ghom',
    ];

    const out: any = { ...word };

    // Array fields: empty array → NULL
    for (const k of ARRAY_FIELDS) {
      const v = out[k];
      if (v == null || (Array.isArray(v) && v.length === 0)) {
        out[k] = null;
      } else if (Array.isArray(v)) {
        // Also filter out empty strings inside arrays
        out[k] = v.map((s: any) => String(s).trim()).filter(Boolean);
        if (out[k].length === 0) out[k] = null;
      }
    }

    // String fields: empty string / whitespace-only → NULL
    for (const k of STRING_FIELDS) {
      const v = out[k];
      if (v == null || String(v).trim() === '') {
        out[k] = null;
      } else {
        out[k] = String(v).trim();
      }
    }

    // Remove undefined keys entirely (not sent to Supabase)
    for (const k of Object.keys(out)) {
      if (out[k] === undefined) delete out[k];
    }

    return out;
  }
}
