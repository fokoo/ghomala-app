/**
 * IChapterRepository — port for chapter CRUD.
 * Adapters: FirestoreChapterAdapter | SupabaseChapterAdapter
 */
import { Chapter } from '../models';

export interface IChapterRepository {
  getChapters(): Promise<Chapter[]>;
  getChapter(id: string): Promise<Chapter | null>;
  saveChapter(chapter: Chapter): Promise<Chapter>;
  deleteChapter(id: string): Promise<void>;
}
export const CHAPTER_REPOSITORY = 'CHAPTER_REPOSITORY';
