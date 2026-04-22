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
    let q = this.supa.client.from('words').select('*', { count: 'exact' });
    if (filters?.validated !== undefined) q = q.eq('validated_bool', filters.validated);
    if (filters?.hasAudio === true) q = q.not('audio_ghomala', 'is', null).neq('audio_ghomala', '');
    if (filters?.hasAudio === false) q = q.or('audio_ghomala.is.null,audio_ghomala.eq.');
    const limit = filters?.limit ?? 25;
    const offset = filters?.offset ?? 0;
    q = q.range(offset, offset + limit - 1).order('created_at', { ascending: false });
    const { data, error, count } = await q;
    if (error) throw error;
    return { words: (data ?? []) as Word[], count: count ?? 0 };
  }

  async getWordById(id: string): Promise<Word> {
    const { data, error } = await this.supa.client.from('words').select('*').eq('id', id).single();
    if (error) throw error;
    return data as Word;
  }

  async getNextWordWithoutAudio(): Promise<Word | null> {
    const { data } = await this.supa.client
      .from('words')
      .select('*')
      .or('audio_ghomala.is.null,audio_ghomala.eq.')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    return (data as Word) ?? null;
  }

  async searchWords(query: string, language: SearchLanguage = 'all'): Promise<Word[]> {
    if (!query.trim()) return [];
    if (language === 'all') return this.searchWordsAll(query);

    if (language === 'ghomala') {
      const { data } = await this.supa.client.from('words').select('*').ilike('word_ghomala', `%${query}%`).limit(25);
      return (data ?? []) as Word[];
    }
    if (language === 'french') {
      const { data } = await this.supa.client.from('words').select('*').ilike('word_ghomala', `%${query}%`).limit(5);
      const { data: arr } = await this.supa.client.rpc('search_words_all', { search_term: query });
      return (arr ?? data ?? []) as Word[];
    }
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
    const ext  = file.name.split('.').pop() ?? 'webm';
    const path = `audio/${idGhom}.${ext}`;
    const { error } = await this.supa.storage
      .from('word-media').upload(path, file, { upsert: true, contentType: file.type });
    if (error) throw error;
    return this.supa.storage.from('word-media').getPublicUrl(path).data.publicUrl;
  }

  async uploadImage(file: File, wordId: string): Promise<string> {
    const ext = file.name.split('.').pop() ?? 'jpg';
    const path = `images/${wordId}.${ext}`;
    const { error } = await this.supa.storage.from('word-media').upload(path, file, { upsert: true, contentType: file.type });
    if (error) throw error;
    return this.supa.storage.from('word-media').getPublicUrl(path).data.publicUrl;
  }

  async importWords(words: Partial<Word>[]): Promise<{ inserted: number; errors: any[] }> {
    const errors: any[] = [];
    let inserted = 0;
    const CHUNK = 50;
    for (let i = 0; i < words.length; i += CHUNK) {
      const chunk = words.slice(i, i + CHUNK).map(w => this.sanitise(w));
      const { data, error } = await this.supa.client
        .from('words').upsert(chunk, { onConflict: 'id_ghom', ignoreDuplicates: false }).select();
      if (error) errors.push({ index: i, message: error.message });
      else inserted += data?.length ?? 0;
    }
    return { inserted, errors };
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
    const arrays: (keyof Word)[] = [
      'others_form_ghomala', 'synonyms', 'antonyms',
      'words_french', 'words_english',
      'examples_ghomala', 'examples_french', 'examples_english', 'class_gram',
    ];
    const out: any = { ...word };
    for (const k of arrays) { if (out[k] == null) out[k] = []; }
    for (const k of Object.keys(out)) { if (out[k] === undefined) delete out[k]; }
    return out;
  }
}
