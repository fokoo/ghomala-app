// ── Word ──────────────────────────────────────────────────────
export interface Word {
  id?: string;
  id_ghom?: string;        // bijective(ghomala) — unique key used for audio lookup
  ghomala: string;         // ONE word or expression (the audio key)
  french?: string[];       // optional translations / examples in French
  english?: string[];      // optional translations / examples in English
  audio_ghomala?: string;  // Supabase Storage URL (.m4a)
  class_gram?: string[];
  author?: string;
  validated_bool?: boolean;
  created_at?: string;
  updated_at?: string;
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

// ── Literature ───────────────────────────────────────────────

export type LiteratureBlockType = 'subtitle' | 'paragraph';

export interface LiteratureBlock {
  id: string;
  type: LiteratureBlockType;
  text_gh?: string;
  text_fr?: string;
  text_en?: string;
}

export interface Literature {
  id: string;
  type: string;             // category code, e.g. "proverbs", "folktale", "poetry"
  topic_gh?: string;
  topic_fr?: string;
  topic_en?: string;
  title_gh?: string;
  title_fr?: string;
  title_en?: string;
  source_gh?: string;
  source_fr?: string;
  source_en?: string;
  audio_url?: string;      // Cloudflare R2 — Ghomala' only
  blocks: LiteratureBlock[];
  created_at?: string;
  updated_at?: string;
}
