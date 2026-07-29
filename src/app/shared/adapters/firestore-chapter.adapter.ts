import { Injectable } from '@angular/core';
import { IChapterRepository } from '../ports/chapter-repository.port';
import { Chapter } from '../models';
import {
  getFirestore, Firestore, collection, doc,
  getDocs, getDoc, setDoc, deleteDoc, query, orderBy,
} from 'firebase/firestore';
import { getApps, initializeApp } from 'firebase/app';
import { environment } from '../../../environments/environment';

/**
 * Recursively removes undefined values from an object/array — Firestore's
 * setDoc() throws "Unsupported field value: undefined" if any nested
 * field (even inside arrays like lessons[].parts[]) is undefined.
 * Converts undefined → null so the field is still present but valid.
 */
function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map(v => stripUndefinedDeep(v)) as any;
  }
  if (value !== null && typeof value === 'object') {
    const out: any = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = v === undefined ? null : stripUndefinedDeep(v);
    }
    return out;
  }
  return value;
}

@Injectable()
export class FirestoreChapterAdapter implements IChapterRepository {
  private readonly db: Firestore;
  private readonly COL = 'chapters';

  constructor() {
    const app = getApps().length ? getApps()[0] : initializeApp(environment.firebase);
    this.db = getFirestore(app);
  }

  async getChapters(): Promise<Chapter[]> {
    const q = query(collection(this.db, this.COL), orderBy('chapter_number', 'asc'));
    const snap = await getDocs(q);
    return snap.docs.map(d => this.hydrate(d.id, d.data()));
  }

  async getChapter(id: string): Promise<Chapter | null> {
    const snap = await getDoc(doc(this.db, this.COL, id));
    return snap.exists() ? this.hydrate(snap.id, snap.data()) : null;
  }

  async saveChapter(chapter: Chapter): Promise<Chapter> {
    const { id, ...data } = this.sanitise(chapter);
    const clean = stripUndefinedDeep({
      ...data,
      updated_at: new Date().toISOString(),
    });
    await setDoc(doc(this.db, this.COL, id), clean);
    return chapter;
  }

  async deleteChapter(id: string): Promise<void> {
    await deleteDoc(doc(this.db, this.COL, id));
  }

  private hydrate(id: string, data: any): Chapter {
    return {
      id,
      chapter_number: data.chapter_number ?? undefined,
      label_gh:       data.label_gh  ?? '',
      label_fr:       data.label_fr  ?? '',
      label_en:       data.label_en  ?? '',
      level:          data.level     ?? undefined,
      author:         data.author    ?? undefined,
      description:    data.description ?? undefined,
      lessons:        Array.isArray(data.lessons) ? data.lessons : [],
      created_at:     data.created_at,
      updated_at:     data.updated_at,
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
    };
  }
}
