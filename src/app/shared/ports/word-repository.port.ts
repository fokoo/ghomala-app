/**
 * IWordRepository — port for word CRUD.
 * Adapters: SupabaseWordAdapter | FirestoreWordAdapter
 */
import { Word } from '../models';

export interface WordFilters {
  validated?: boolean;
  hasAudio?: boolean;
  limit?: number;
  offset?: number;
}

export interface IWordRepository {
  getWords(filters?: WordFilters): Promise<{ words: Word[]; count: number }>;
  getWord(id: string): Promise<Word | null>;
  getWordByIdGhom(idGhom: string): Promise<Word | null>;
  getWordsByIdGhoms(idGhoms: string[]): Promise<Map<string, Word>>;
  getNextWordWithoutAudio(excludeId?: string): Promise<Word | null>;
  searchWords(query: string, language?: string): Promise<Word[]>;
  createWord(word: Partial<Word>): Promise<Word>;
  updateWord(id: string, word: Partial<Word>): Promise<Word>;
  deleteWord(id: string): Promise<void>;
  exportWords(filters?: { validated?: boolean }): Promise<Word[]>;
  getStats(): Promise<{ total: number; validated: number; withAudio: number }>;
}
export const WORD_REPOSITORY = 'WORD_REPOSITORY';
