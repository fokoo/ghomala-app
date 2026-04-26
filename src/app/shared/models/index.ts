// ── Word ──────────────────────────────────────────────────────
export interface Word {
  id?: string;
  id_ghom?: string;
  word_ghomala: string;
  others_form_ghomala?: string[];
  synonyms?: string[];
  antonyms?: string[];
  plural_ghomala?: string;
  words_french?: string[];
  words_english?: string[];
  examples_ghomala?: string[];
  examples_french?: string[];
  examples_english?: string[];
  class_gram?: string[];
  author?: string;
  validated_bool?: boolean;
  audio_ghomala?: string;
  tone_pattern_ghomala?: string;
  variants_ghomala?: string;
  image_url?: string;
  created_at?: string;
  updated_at?: string;
  created_by?: string;
}

// ── Lesson (matches ghomala-hybrid structure) ─────────────────
export interface LessonPart {
  id: string;
  label_gh?: string;
  label_fr?: string;
  label_en?: string;
  audio?: string;
  content_gh: string;
  content_fr: string;
  content_en: string;
  question_gh?: string;
  question_fr?: string;
  question_en?: string;
  answers_gh?: string[];
  answers_fr?: string[];
  answers_en?: string[];
}

export interface LessonItem {
  id: string;
  label_gh: string;
  label_fr: string;
  label_en: string;
  audio?: string;
  parts: LessonPart[];
}

export type ChapterLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export interface Chapter {
  id: string;
  chapter_number?: number;
  label_gh: string;
  label_fr: string;
  label_en: string;
  level?: ChapterLevel;
  author?: string;
  description?: string;
  lessons: LessonItem[];
  created_at?: string;
  updated_at?: string;
}

// ── Profile ───────────────────────────────────────────────────
export interface Profile {
  id: string;
  email: string;
  role: 'admin' | 'editor' | 'viewer';
  full_name?: string;
  created_at?: string;
}

// ── Dashboard ─────────────────────────────────────────────────
export type SearchLanguage = 'ghomala' | 'french' | 'english' | 'all';

export interface DashboardStats {
  totalWords: number;
  validatedWords: number;
  pendingWords: number;
  wordsWithAudio: number;
  wordsWithoutAudio: number;
  totalLessons: number;
  totalUsers: number;
  recentWords: Word[];
}
