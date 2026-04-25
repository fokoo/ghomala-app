import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Chapter } from '../models';

@Injectable({ providedIn: 'root' })
export class ChapterService {

  constructor(private supa: SupabaseService) {}

  async getChapters(): Promise<Chapter[]> {
    const { data, error } = await this.supa.client
      .from('chapters')
      .select('*')
      .order('chapter_number', { ascending: true, nullsFirst: false });
    if (error) throw error;
    return (data ?? []).map(this.hydrate);
  }

  async getChapter(id: string): Promise<Chapter | null> {
    const { data, error } = await this.supa.client
      .from('chapters')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    return data ? this.hydrate(data) : null;
  }

  async saveChapter(chapter: Chapter): Promise<Chapter> {
    console.log('Saving chapter to database', chapter);
    const row = this.sanitise(chapter);
    console.log('Sanitised chapter data', row);
    const { data, error } = await this.supa.client
      .from('chapters')
      .upsert(row, { onConflict: 'id' })
      .select()
      .single();
    if (error) throw error;
    console.log('Chapter saved successfully', data);
    return this.hydrate(data);
  }

  async deleteChapter(id: string): Promise<void> {
    const { error } = await this.supa.client
      .from('chapters')
      .delete()
      .eq('id', id);
    if (error) throw error;
  }

  totalLessons(chapters: Chapter[]): number {
    return chapters.reduce((s, ch) => s + (ch.lessons?.length ?? 0), 0);
  }

  private hydrate(row: any): Chapter {
    return {
      id:             row.id,
      chapter_number: row.chapter_number ?? undefined,
      label_gh:       row.label_gh  ?? '',
      label_fr:       row.label_fr  ?? '',
      label_en:       row.label_en  ?? '',
      level:          row.level     ?? undefined,
      author:         row.author    ?? undefined,
      description:    row.description ?? undefined,
      lessons:        Array.isArray(row.lessons) ? row.lessons : [],
      created_at:     row.created_at,
      updated_at:     row.updated_at,
    };
  }

  private sanitise(ch: Chapter): any {
    const out: any = {
      id:             ch.id,
      label_gh:       ch.label_gh  || null,
      label_fr:       ch.label_fr  || null,
      label_en:       ch.label_en  || null,
      lessons:        ch.lessons   ?? [],
      chapter_number: ch.chapter_number ?? null,
      level:          ch.level     || null,
      author:         ch.author    || null,
      description:    ch.description || null,
      updated_at:     new Date().toISOString(),
    };
    // Remove undefined keys
    Object.keys(out).forEach(k => out[k] === undefined && delete out[k]);
    return out;
  }
}
