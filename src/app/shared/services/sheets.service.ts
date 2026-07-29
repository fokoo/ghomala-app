import { Injectable } from '@angular/core';
import { Word, Chapter, LessonItem, ChapterLevel } from '../models';
import { RichWordInput, expandWord, splitExamples } from './word-expander';

@Injectable({ providedIn: 'root' })
export class SheetsService {

  // ── Public API ──────────────────────────────────────────────

  async fetchCsv(url: string): Promise<string[][]> {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) throw new Error(`Sheets fetch failed: ${res.status} ${res.statusText}`);
    return this.parseCsv(await res.text());
  }

  /**
   * Fetch a Google Sheets CSV of words and expand each row into
   * flat Word rows using word-expander (one row per word/expression).
   */
  async fetchWords(url: string): Promise<RichWordInput[]> {
    const rows = await this.fetchCsv(url);
    if (rows.length < 2) return [];
    const headers = rows[0].map(h => h.trim().toLowerCase());
    const out: RichWordInput[] = [];

    for (const row of rows.slice(1)) {
      if (!row.some(c => c.trim())) continue;
      const r: Record<string, string> = {};
      headers.forEach((h, i) => { r[h] = (row[i] ?? '').trim(); });

      const mapped = this.mapWordRow(r);
      if (mapped.ghomala) {
        // Normal case: 'word' column had a value
        out.push(mapped);
        continue;
      }

      // Recovery: no 'word' value, but expressions_examples/comments may
      // still hold one or more Ghomala expressions. Without this, ~35-40%
      // of rows in the CompletDataBaseGhomala sheet get silently dropped.
      const rawExpr = (r['expressions_examples'] || r['examples_ghomala'] || r['comments'] || '').trim();
      if (!rawExpr) continue;

      for (const expr of splitExamples(rawExpr)) {
        out.push({ ...mapped, ghomala: expr, examples_ghomala: [] });
      }
    }
    return out;
  }

  async fetchLessons(url: string): Promise<Record<string, string>[]> {
    const rows = await this.fetchCsv(url);
    if (rows.length < 2) return [];
    const headers = rows[0].map(h => h.trim().toLowerCase());
    return rows.slice(1)
      .filter(row => row.some(c => c.trim()))
      .map(row => {
        const r: Record<string, string> = {};
        headers.forEach((h, i) => { r[h] = (row[i] ?? '').trim(); });
        return r;
      });
  }

  /**
   * Parse a published Google Sheet CSV into an array of Chapter objects.
   *
   * Expected flat structure (one row per LessonPart):
   *
   *  chapter_id | chapter_num | chapter_level | chapter_gh | chapter_fr | chapter_en |
   *  chapter_description | chapter_author |
   *  lesson_id | lesson_gh | lesson_fr | lesson_en |
   *  part_id | part_label_gh | part_label_fr | part_label_en |
   *  content_gh | content_fr | content_en |
   *  question_gh | question_fr | question_en |
   *  answers_gh  | answers_fr  | answers_en
   *
   *  answers_* cells use " | " as separator between choices.
   *  Columns are matched case-insensitively.
   */
  async fetchChapters(url: string): Promise<Chapter[]> {
    const rows = await this.fetchCsv(url);
    if (rows.length < 2) throw new Error('Sheet has no data rows');

    const headers = rows[0].map(h => h.trim().toLowerCase());
    const dataRows = rows.slice(1).filter(r => r.some(c => c.trim()));

    const norm = (row: string[], key: string): string => {
      const idx = headers.indexOf(key.toLowerCase());
      return idx >= 0 ? (row[idx] ?? '').trim() : '';
    };

    const splitPipe = (s: string): string[] =>
      s ? s.split('|').map(x => x.trim()).filter(Boolean) : [];

    const chapMap   = new Map<string, Chapter>();
    const lessonMap = new Map<string, LessonItem>();

    for (const row of dataRows) {
      const chId = norm(row, 'chapter_id');
      if (!chId) continue;

      // ── Chapter ────────────────────────────────────────────
      if (!chapMap.has(chId)) {
        const lvl = norm(row, 'chapter_level');
        chapMap.set(chId, {
          id:             chId,
          chapter_number: Number(norm(row, 'chapter_num'))  || undefined,
          label_gh:       norm(row, 'chapter_gh'),
          label_fr:       norm(row, 'chapter_fr'),
          label_en:       norm(row, 'chapter_en'),
          level:          (['Beginner','Intermediate','Advanced'].includes(lvl)
                            ? lvl as ChapterLevel : undefined),
          author:         norm(row, 'chapter_author')      || undefined,
          description:    norm(row, 'chapter_description') || undefined,
          lessons:        [],
        });
      }
      const chapter = chapMap.get(chId)!;

      // ── Lesson ─────────────────────────────────────────────
      const lessonId  = norm(row, 'lesson_id');
      const lessonKey = `${chId}::${lessonId}`;
      if (lessonId && !lessonMap.has(lessonKey)) {
        const lesson: LessonItem = {
          id:       lessonId,
          label_gh: norm(row, 'lesson_gh'),
          label_fr: norm(row, 'lesson_fr'),
          label_en: norm(row, 'lesson_en'),
          parts:    [],
        };
        chapter.lessons.push(lesson);
        lessonMap.set(lessonKey, lesson);
      }
      const lesson = lessonMap.get(lessonKey);
      if (!lesson) continue;

      // ── Part ───────────────────────────────────────────────
      const partId = norm(row, 'part_id');
      if (!partId) continue;

      lesson.parts.push({
        id:          partId,
        label_gh:    norm(row, 'part_label_gh') || undefined,
        label_fr:    norm(row, 'part_label_fr') || undefined,
        label_en:    norm(row, 'part_label_en') || undefined,
        content_gh:  norm(row, 'content_gh'),
        content_fr:  norm(row, 'content_fr'),
        content_en:  norm(row, 'content_en'),
        question_gh: norm(row, 'question_gh') || undefined,
        question_fr: norm(row, 'question_fr') || undefined,
        question_en: norm(row, 'question_en') || undefined,
        answers_gh:  splitPipe(norm(row, 'answers_gh')),
        answers_fr:  splitPipe(norm(row, 'answers_fr')),
        answers_en:  splitPipe(norm(row, 'answers_en')),
      });
    }

    if (!chapMap.size) throw new Error('No chapter data found in sheet');
    return Array.from(chapMap.values());
  }

  // ── Row mapping ─────────────────────────────────────────────

  /**
   * Map a raw row (Firebase JSON / Google Sheets CSV / import JSON)
   * to a RichWordInput for word-expander.
   * Handles legacy Firebase field names and new schema field names.
   */
  /**
   * Map a raw row from CompletDataBaseGhomalaPublished JSON / CSV.
   *
   * Field mapping:
   *   word                        → ghomala (main word)
   *   word_in_french              → french
   *   word_in_english             → english
   *   expressions_examples        → examples_ghomala (split by # | then sentences)
   *   expressions_examples_in_french  → examples in French (informational only)
   *   expressions_examples_in_english → examples in English
   *   synonyms                    → synonyms (comma-separated)
   *   antonyms                    → antonyms
   *   plural                      → plural
   *   others_forms                → other_forms
   *   classes_in_fr_en            → class_gram
   *   tags_in_fr_en               → appended to class_gram
   *   autor                       → author
   *   validated                   → validated_bool (1 = true)
   *   notes_in_french / notes_ghomala → extra examples
   */
  mapWordRow(r: Record<string, string> | any): RichWordInput {
    const str = (v: any): string | undefined => {
      const s = String(v ?? '').trim();
      return s || undefined;
    };
    const arr = (v: any): string[] =>
      str(v) ? str(v)!.split(/[,،]/).map(s => s.trim()).filter(Boolean) : [];
    const g = (keys: string[]): string | undefined =>
      keys.map(k => r[k]).map(v => str(v)).find(v => v !== undefined);

    // Main Ghomala' text — 'word' field, or fall back to legacy names
    const ghomala = g(['word', 'ghomala', 'word_ghomala', 'sgomala']) ?? '';

    // Translations
    const french  = arr(g(['word_in_french',  'french', 'words_french',  'sfransi']));
    const english = arr(g(['word_in_english', 'english','words_english', 'sgrisi']));

    // expressions_examples: use as examples_ghomala (expander will split + expand)
    const exGhRaw = [
      str(g(['expressions_examples', 'examples_ghomala', 'comments'])),
      str(g(['notes_ghomala'])),
    ].filter(Boolean).join(' # ');

    // class_gram: combine classes_in_fr_en + tags_in_fr_en
    const classGram = [
      ...arr(g(['classes_in_fr_en', 'class_gram', 'class'])),
      ...arr(g(['tags_in_fr_en', 'tags', 'topic'])).filter(t =>
        // tags_in_fr_en can contain multiple tags like "Zoology Animal"
        t.split(/\s+/).length <= 3
      ),
    ].filter((v, i, a) => v && a.indexOf(v) === i); // unique

    // validated: 1 → true, else false
    const validatedRaw = str(g(['validated', 'validated_bool']));
    const validated = validatedRaw === '1';

    return {
      ghomala,
      french:           french.length  ? french  : undefined,
      english:          english.length ? english : undefined,
      synonyms:         arr(g(['synonyms'])),
      antonyms:         arr(g(['antonyms'])),
      plural:           str(g(['plural', 'plural_ghomala'])),
      other_forms:      arr(g(['others_forms', 'others_form_ghomala', 'other_forms'])),
      examples_ghomala: exGhRaw ? [exGhRaw] : [],
      class_gram:       classGram,
      author:           str(g(['autor', 'author'])),
    };
  }


  mapAndExpand(row: any): Partial<Word>[] {
    return expandWord(this.mapWordRow(row));
  }

  // ── Separator config — change these to adjust splitting behaviour ──
  /** Primary separators checked in order. First match wins. */
  static readonly EXAMPLE_SEPARATORS = ['#', '|', ';'] as const;

  // ── Smart example splitter ───────────────────────────────────

  /**
   * Split a string of examples into individual sentences.
   * Priority: # (hash) → | (pipe) → ; (semicolon) → sentence-ending punctuation . ? !
   * Edit SheetsService.EXAMPLE_SEPARATORS to change the order.
   */
  splitExamples(data: string): string[] {
    if (!data || typeof data !== 'string') return [];

    const clean = (s: string) => this.basicClean(s);
    let isSplit = false;
    const sentences: string[] = [];

    // 1. Explicit separators — checked in EXAMPLE_SEPARATORS order, first match wins
    for (const sep of SheetsService.EXAMPLE_SEPARATORS) {
      if (data.includes(sep)) {
        sentences.push(...data.split(sep).map(clean).filter(s => s !== ''));
        isSplit = true;
        break;
      }
    }

    // 2. Period splitting (fallback)
    if (data.includes('.') && !isSplit) {
      sentences.push(
        ...data.split('.').map(clean).filter(s => s !== '')
          .map(s => s.endsWith('.') ? s : s + '.')
      );
    }

    // 3. Question mark — either top-level or inside existing sentences
    if (data.includes('?') && !isSplit) {
      if (sentences.length === 0) {
        sentences.push(
          ...data.split('?').map(s => s.trim()).filter(s => s !== '')
            .map(s => s.endsWith('?') ? s : s + '?')
        );
      } else {
        const further: string[] = [];
        sentences.forEach(s => {
          if (s.includes('?')) {
            further.push(
              ...s.split('?').map(s => s.trim()).filter(s => s !== '')
                .map(s => (s.endsWith('?') || s.endsWith('.')) ? s : s + '?')
            );
          } else { further.push(s); }
        });
        sentences.length = 0;
        sentences.push(...further);
      }
    }

    // 4. Exclamation mark — same pattern
    if (data.includes('!') && !isSplit) {
      if (sentences.length === 0) {
        sentences.push(
          ...data.split('!').map(clean).filter(s => s !== '')
            .map(s => s.endsWith('!') ? s : s + '!')
        );
      } else {
        const further: string[] = [];
        sentences.forEach(s => {
          if (s.includes('!')) {
            further.push(
              ...s.split('!').map(s => s.trim()).filter(s => s !== '')
                .map(s => (s.endsWith('!') || s.endsWith('?') || s.endsWith('.')) ? s : s + '!')
            );
          } else { further.push(s); }
        });
        sentences.length = 0;
        sentences.push(...further);
      }
    }

    return sentences.length > 0 ? sentences : [data.toString()];
  }

  // ── Helpers ─────────────────────────────────────────────────

  private basicClean(s: string): string {
    return s.trim().replace(/\s+/g, ' ');
  }

  private splitByComma(val: any): string[] {
    if (Array.isArray(val)) return (val as any[]).map(String).filter(Boolean);
    if (!val || !String(val).trim()) return [];
    return String(val).split(/\s*,\s*/).map(s => s.trim()).filter(Boolean);
  }

  // ── CSV parser ───────────────────────────────────────────────

  private parseCsv(text: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch   = text[i];
      const next = text[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') { cell += '"'; i++; }
        else if (ch === '"')            { inQuotes = false; }
        else                            { cell += ch; }
      } else {
        if      (ch === '"')               { inQuotes = true; }
        else if (ch === ',')               { row.push(cell); cell = ''; }
        else if (ch === '\r' || ch === '\n') {
          if (ch === '\r' && next === '\n') i++;
          row.push(cell); cell = '';
          if (row.length > 0) rows.push(row);
          row = [];
        } else { cell += ch; }
      }
    }
    if (cell || row.length) { row.push(cell); if (row.length) rows.push(row); }
    return rows;
  }

  // ── Ghomala normalisation ────────────────────────────────────

  /**
   * Normalise a Ghomala' string for display/storage.
   * Unifies Unicode lookalikes to canonical Ghomala' characters.
   */
  normalizeGhomala(text: string | undefined): string {
    if (!text) return '';
    const temp = text.trim().split(/[.,!?]/).map(s => s.trim()).filter(s => s !== '');
    const t = temp.length === 1 ? temp[0] : text;
    return t
      // Apostrophes / glottal stops → standard apostrophe (U+0027)
      .replace(/[\u2019\u02BC\u02B9\u0060\u00B4\u2032\uA78C]/g, "'")
      // ʉ lookalikes (U+1D7E, U+1D99) → ʉ (U+0289)
      .replace(/[\u1D7E\u1D99]/g, '\u0289')
      // ŋ lookalike η (U+03B7) → ŋ (U+014B)
      .replace(/\u03B7/g, '\u014B')
      // ǝ (U+01DD, latin turned e) → ə (U+0259, schwa)
      .replace(/\u01DD/g, '\u0259')
      // ɔ lookalike ↄ (U+2184) → ɔ (U+0254)
      .replace(/\u2184/g, '\u0254')
      // NFC compose combining marks
      .normalize('NFC')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Normalise a Ghomala' string for use as an ID (apply normalizeGhomala then lowercase).
   */
  normalizeForId(text: string | undefined): string {
    return this.normalizeGhomala(text).toLowerCase();
  }

}
