import { Injectable } from '@angular/core';
import { ILiteratureRepository } from '../ports/literature-repository.port';
import { Literature } from '../models';
import {
  getFirestore, Firestore, collection, doc,
  getDocs, getDoc, setDoc, deleteDoc, query, orderBy,
} from 'firebase/firestore';
import { getApps, initializeApp } from 'firebase/app';
import { environment } from '../../../environments/environment';

/**
 * Recursively removes undefined values — Firestore's setDoc() throws
 * "Unsupported field value: undefined" if any nested field (even inside
 * arrays like blocks[]) is undefined. Converts undefined → null.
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
export class FirestoreLiteratureAdapter implements ILiteratureRepository {
  private readonly db: Firestore;
  private readonly COL = 'literature';

  constructor() {
    const app = getApps().length ? getApps()[0] : initializeApp(environment.firebase);
    this.db = getFirestore(app);
  }

  async getAll(): Promise<Literature[]> {
    const q = query(collection(this.db, this.COL), orderBy('type', 'asc'));
    const snap = await getDocs(q);
    return snap.docs.map(d => this.hydrate(d.id, d.data()));
  }

  async getOne(id: string): Promise<Literature | null> {
    const snap = await getDoc(doc(this.db, this.COL, id));
    return snap.exists() ? this.hydrate(snap.id, snap.data()) : null;
  }

  async save(item: Literature): Promise<Literature> {
    const { id, ...data } = this.sanitise(item);
    const clean = stripUndefinedDeep({
      ...data,
      updated_at: new Date().toISOString(),
    });
    await setDoc(doc(this.db, this.COL, id), clean);
    return item;
  }

  async delete(id: string): Promise<void> {
    await deleteDoc(doc(this.db, this.COL, id));
  }

  private hydrate(id: string, data: any): Literature {
    return {
      id,
      type:       data.type      ?? '',
      topic_gh:   data.topic_gh  ?? undefined,
      topic_fr:   data.topic_fr  ?? undefined,
      topic_en:   data.topic_en  ?? undefined,
      title_gh:   data.title_gh  ?? undefined,
      title_fr:   data.title_fr  ?? undefined,
      title_en:   data.title_en  ?? undefined,
      source_gh:  data.source_gh ?? undefined,
      source_fr:  data.source_fr ?? undefined,
      source_en:  data.source_en ?? undefined,
      audio_url:  data.audio_url ?? undefined,
      blocks:     Array.isArray(data.blocks) ? data.blocks : [],
      created_at: data.created_at,
      updated_at: data.updated_at,
    };
  }

  private sanitise(item: Literature): any {
    return {
      id:         item.id,
      type:       item.type      || '',
      topic_gh:   item.topic_gh  || null,
      topic_fr:   item.topic_fr  || null,
      topic_en:   item.topic_en  || null,
      title_gh:   item.title_gh  || null,
      title_fr:   item.title_fr  || null,
      title_en:   item.title_en  || null,
      source_gh:  item.source_gh || null,
      source_fr:  item.source_fr || null,
      source_en:  item.source_en || null,
      audio_url:  item.audio_url || null,
      blocks:     item.blocks    ?? [],
    };
  }
}
