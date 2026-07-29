import { Injectable, NgZone } from '@angular/core';
import { IWordRepository, WordFilters } from '../ports/word-repository.port';
import { SupabaseService } from '../services/supabase.service';
import { AuthService } from '../services/auth.service';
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

  constructor(private supa: SupabaseService, private zone: NgZone, private authSvc: AuthService) {}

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

  async getWordByIdGhom(idGhom: string): Promise<Word | null> {
    const { data, error } = await this.zone.runOutsideAngular(() =>
      this.supa.client.from('words').select('*').eq('id_ghom', idGhom).maybeSingle()
    );
    if (error) throw error;
    return data as Word | null;
  }

  /**
   * Batch existence check — one request for up to ~500 id_ghoms instead of
   * one request per row. This is what makes bulk import fast instead of
   * appearing to hang for large sheets/JSON imports.
   */
  async getWordsByIdGhoms(idGhoms: string[]): Promise<Map<string, Word>> {
    const map = new Map<string, Word>();
    if (!idGhoms.length) return map;

    const CHUNK = 500;
    for (let i = 0; i < idGhoms.length; i += CHUNK) {
      const slice = idGhoms.slice(i, i + CHUNK);
      const { data, error } = await this.zone.runOutsideAngular(() =>
        this.supa.client.from('words').select('*').in('id_ghom', slice)
      );
      if (error) throw error;
      for (const w of (data ?? []) as Word[]) {
        if (w.id_ghom) map.set(w.id_ghom, w);
      }
    }
    return map;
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

  /**
   * All writes go through the `word-write` Edge Function, which verifies
   * the Firebase ID token + role server-side before touching the DB with
   * the service-role key. The browser never holds that key.
   */
  private async callSecureWrite(action: 'create' | 'update' | 'delete', payload: any): Promise<any> {
    const idToken = await this.authSvc.getIdToken();
    if (!idToken) throw new Error('Not signed in — please sign in again.');

    const res = await this.zone.runOutsideAngular(() =>
      withTimeout(
        fetch(`${this.supa.functionsUrl}/word-write`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${idToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ action, payload }),
        }),
        15_000, `Word ${action}`,
      )
    );

    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error ?? `Word ${action} failed (${res.status})`);
    return body.data;
  }

  async createWord(word: Partial<Word>): Promise<Word> {
    const row = this.sanitise(word);
    if (!navigator.onLine) throw new Error('No internet connection.');
    console.log('[SupabaseWord] insert:', row);
    return await this.callSecureWrite('create', row);
  }

  async updateWord(id: string, word: Partial<Word>): Promise<Word> {
    const row = this.sanitise(word);
    if (!navigator.onLine) throw new Error('No internet connection.');
    return await this.callSecureWrite('update', { id, data: row });
  }

  async deleteWord(id: string): Promise<void> {
    await this.callSecureWrite('delete', { id });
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
