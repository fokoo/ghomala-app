
import { Injectable, NgZone } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Chapter } from '../models';
import {
  initializeApp, getApps, FirebaseApp,
} from 'firebase/app';
import {
  getFirestore, Firestore, collection, doc,
  getDocs, setDoc, deleteDoc, query, orderBy,
} from 'firebase/firestore';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ChapterService {

  private fb:  FirebaseApp;
  private db:  Firestore;
  private readonly COL = 'chapters';

  constructor(private supa: SupabaseService, private zone: NgZone) {
    this.fb = getApps().length ? getApps()[0] : initializeApp(environment.firebaseConfig);
    this.db = getFirestore(this.fb);
  }

  // ── Read (Supabase — admin platform source of truth) ─────────

  async getChapters(): Promise<Chapter[]> {
    const { data, error } = await this.zone.runOutsideAngular(() =>
      this.supa.client
        .from('chapters').select('*')
        .order('chapter_number', { ascending: true, nullsFirst: false })
    );
    if (error) throw error;
    return (data ?? []).map(this.hydrate);
  }

  async getChapter(id: string): Promise<Chapter | null> {
    const { data, error } = await this.zone.runOutsideAngular(() =>
      this.supa.client.from('chapters').select('*').eq('id', id).maybeSingle()
    );
    if (error) throw error;
    return data ? this.hydrate(data) : null;
  }

  // ── Write (Supabase + Firestore in sync) ──────────────────────

  async saveChapter(chapter: Chapter): Promise<Chapter> {
    const row = this.sanitise(chapter);

    // 1. Save to Supabase
    const { data, error } = await this.zone.runOutsideAngular(() =>
      this.supa.client
        .from('chapters').upsert(row, { onConflict: 'id' }).select().single()
    );
    if (error) throw error;
    const saved = this.hydrate(data);

    // 2. Mirror to Firestore (non-fatal — log error but don't throw)
    try {
      const { id, ...rest } = row;
      await setDoc(doc(collection(this.db, this.COL), id), {
        ...rest,
        updated_at: new Date().toISOString(),
      });
    } catch (fbErr: any) {
      console.warn('[ChapterService] Firestore sync failed:', fbErr.message);
    }

    return saved;
  }

  async deleteChapter(id: string): Promise<void> {
    // 1. Delete from Supabase
    const { error } = await this.zone.runOutsideAngular(() =>
      this.supa.client.from('chapters').delete().eq('id', id)
    );
    if (error) throw error;

    // 2. Delete from Firestore (non-fatal)
    try {
      await deleteDoc(doc(collection(this.db, this.COL), id));
    } catch (fbErr: any) {
      console.warn('[ChapterService] Firestore delete failed:', fbErr.message);
    }
  }

  totalLessons(chapters: Chapter[]): number {
    return chapters.reduce((s, ch) => s + (ch.lessons?.length ?? 0), 0);
  }

  // ── Helpers ───────────────────────────────────────────────────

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
    return {
      id:             ch.id,
      chapter_number: ch.chapter_number ?? null,
      label_gh:       ch.label_gh  || null,
      label_fr:       ch.label_fr  || null,
      label_en:       ch.label_en  || null,
      level:          ch.level     || null,
      author:         ch.author    || null,
      description:    ch.description || null,
      lessons:        ch.lessons   ?? [],
      updated_at:     new Date().toISOString(),
    };
  }
}
