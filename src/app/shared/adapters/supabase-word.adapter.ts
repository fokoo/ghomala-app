import { Injectable, NgZone } from '@angular/core';
import { IWordRepository, WordFilters } from '../ports/word-repository.port';
import { SupabaseService } from '../services/supabase.service';
import { Word } from '../models';
import { expandWord, generateIdGhom, RichWordInput } from '../services/word-expander';

function withTimeout<T>(p: PromiseLike<T>, ms: number, label: string): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, rej) => {
    t = setTimeout(() => rej(new Error(`${label} timed out after ${ms / 1000}s`)), ms);
  });
  return Promise.race([Promise.resolve(p), timeout]).finally(() => clearTimeout(t));
}

@Injectable()
export class SupabaseWordAdapter implements IWordRepository {

  constructor(private supa: SupabaseService, private zone: NgZone) {}

  async getWords(filters?: WordFilters): Promise<{ words: Word[]; count: number }> {
    let q = this.supa.client.from('words').select('*', { count: 'exact' });
    if (filters?.validated !== undefined) q = q.eq('validated_bool', filters.validated);
    if (filters?.hasAudio === true)  q = q.not('audio_ghomala', 'is', null);
    if (filters?.hasAudio === false) q = q.is('audio_ghomala', null);
    const limit = filters?.limit ?? 25;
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
    let q = this.supa.client.from('words').select('*')
      .is('audio_ghomala', null).order('ghomala', { ascending: true });
    if (excludeId) q = q.neq('id', excludeId);
    const { data } = await this.zone.runOutsideAngular(() => q.limit(1).maybeSingle());
    return (data as Word) ?? null;
  }

  async searchWords(query: string, language = 'all'): Promise<Word[]> {
    if (!query.trim()) return [];
    if (language === 'ghomala') {
      const { data } = await this.zone.runOutsideAngular(() =>
        this.supa.client.from('words').select('*')
          .ilike('ghomala', `%${query}%`).limit(50)
      );
      return (data ?? []) as Word[];
    }
    const { data } = await this.zone.runOutsideAngular(() =>
      this.supa.client.rpc('search_words_all', { search_term: query })
    );
    return (data ?? []) as Word[];
  }

  async createWord(word: Partial<Word>): Promise<Word> {
    const row = this.sanitise(word);
    if (!navigator.onLine) throw new Error('No internet connection.');
    console.log('[SupabaseWord] insert:', row);
    const { data, error } = await this.zone.runOutsideAngular(() =>
      withTimeout(
        this.supa.client.from('words').insert(row).select().single(),
        15_000, 'Create word'
      )
    );
    if (error) throw error;
    return data as Word;
  }

  async updateWord(id: string, word: Partial<Word>): Promise<Word> {
    const row = this.sanitise(word);
    if (!navigator.onLine) throw new Error('No internet connection.');
    const { data, error } = await this.zone.runOutsideAngular(() =>
      withTimeout(
        this.supa.client.from('words').update(row).eq('id', id).select().single(),
        15_000, 'Update word'
      )
    );
    if (error) throw error;
    return data as Word;
  }

  async deleteWord(id: string): Promise<void> {
    const { error } = await this.zone.runOutsideAngular(() =>
      this.supa.client.from('words').delete().eq('id', id)
    );
    if (error) throw error;
  }

  async exportWords(filters?: { validated?: boolean }): Promise<Word[]> {
    let q = this.supa.client.from('words').select('*').order('ghomala');
    if (filters?.validated !== undefined) q = q.eq('validated_bool', filters.validated);
    const { data, error } = await this.zone.runOutsideAngular(() => q);
    if (error) throw error;
    return (data ?? []) as Word[];
  }

  async getStats(): Promise<{ total: number; validated: number; withAudio: number }> {
    const [{ count: total }, { count: validated }, { count: withAudio }] =
      await this.zone.runOutsideAngular(() =>
        Promise.all([
          this.supa.client.from('words').select('*', { count: 'exact', head: true }),
          this.supa.client.from('words').select('*', { count: 'exact', head: true }).eq('validated_bool', true),
          this.supa.client.from('words').select('*', { count: 'exact', head: true }).not('audio_ghomala', 'is', null),
        ])
      );
    return { total: total ?? 0, validated: validated ?? 0, withAudio: withAudio ?? 0 };
  }

  private sanitise(word: Partial<Word>): any {
    const out: any = { ...word };
    if (out.ghomala) out.ghomala = String(out.ghomala).trim();
    if (!out.id_ghom && out.ghomala) out.id_ghom = generateIdGhom(out.ghomala);
    for (const k of ['french', 'english', 'class_gram']) {
      if (!Array.isArray(out[k]) || !out[k].length) out[k] = null;
      else { out[k] = out[k].map((s: string) => String(s).trim()).filter(Boolean); if (!out[k].length) out[k] = null; }
    }
    for (const k of ['audio_ghomala', 'author', 'id_ghom']) {
      if (!out[k] || !String(out[k]).trim()) out[k] = null;
    }
    Object.keys(out).forEach(k => out[k] === undefined && delete out[k]);
    return out;
  }
}
