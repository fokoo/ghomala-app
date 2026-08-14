import { Injectable } from '@angular/core';
import * as XLSX from 'xlsx';
import { Chapter, LessonItem, LessonPart } from '../models';

/**
 * Natural/alphanumeric comparison — splits strings into numeric and
 * non-numeric chunks so "L2" sorts before "L10" (unlike plain string
 * comparison, which would put "L10" before "L2"). Used to order lessons
 * by their lesson_id since the Lessons sheet no longer has a separate
 * order_index column.
 */
function naturalCompare(a: string, b: string): number {
  const chunk = (s: string) => s.match(/\d+|\D+/g) ?? [s];
  const ac = chunk(a), bc = chunk(b);
  const len = Math.max(ac.length, bc.length);
  for (let i = 0; i < len; i++) {
    const x = ac[i] ?? '', y = bc[i] ?? '';
    const xNum = /^\d+$/.test(x), yNum = /^\d+$/.test(y);
    if (xNum && yNum) {
      const diff = Number(x) - Number(y);
      if (diff !== 0) return diff;
    } else if (x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return 0;
}

@Injectable({ providedIn: 'root' })
export class ExcelService {

  // ── Export ────────────────────────────────────────────────────

  /** Export all chapters/lessons to a .xlsx file (browser-compatible via SheetJS). */
  exportChapters(chapters: Chapter[], filename = 'lessons-export.xlsx'): void {
    const wb = XLSX.utils.book_new();

    // ── Sheet 1: flat parts table ─────────────────────────────
    const rows: any[] = [];

    for (const ch of chapters) {
      for (const lesson of (ch.lessons ?? [])) {
        for (const part of (lesson.parts ?? [])) {
          rows.push({
            chapter_id:  ch.id,
            chapter_num: ch.chapter_number ?? '',
            chapter_level: ch.level ?? '',
            chapter_author: ch.author ?? '',
            chapter_description: ch.description ?? '',
            chapter_gh:  ch.label_gh ?? '',
            chapter_fr:  ch.label_fr ?? '',
            chapter_en:  ch.label_en ?? '',
            lesson_id:   lesson.id,
            lesson_gh:   lesson.label_gh ?? '',
            lesson_fr:   lesson.label_fr ?? '',
            lesson_en:   lesson.label_en ?? '',
            lesson_audio: lesson.audio ?? '',
            part_id:     part.id,
            part_label_gh: part.label_gh ?? '',
            part_label_fr: part.label_fr ?? '',
            part_label_en: part.label_en ?? '',
            part_audio:  part.audio ?? '',
            content_gh:  part.content_gh ?? '',
            content_fr:  part.content_fr ?? '',
            content_en:  part.content_en ?? '',
            question_gh: part.question_gh ?? '',
            question_fr: part.question_fr ?? '',
            question_en: part.question_en ?? '',
            answers_gh:  (part.answers_gh ?? []).join(' | '),
            answers_fr:  (part.answers_fr ?? []).join(' | '),
            answers_en:  (part.answers_en ?? []).join(' | '),
          });
        }
      }
    }

    const ws1 = XLSX.utils.json_to_sheet(rows);

    // Set column widths
    ws1['!cols'] = [
      {wch:10},{wch:6},{wch:14},{wch:12},{wch:30},   // chapter meta
      {wch:28},{wch:28},{wch:28},                      // chapter labels
      {wch:10},{wch:28},{wch:28},{wch:28},{wch:35},    // lesson
      {wch:8},{wch:22},{wch:22},{wch:22},{wch:35},     // part meta
      {wch:45},{wch:45},{wch:45},                      // content
      {wch:38},{wch:38},{wch:38},                      // questions
      {wch:28},{wch:28},{wch:28},                      // answers
    ];

    XLSX.utils.book_append_sheet(wb, ws1, 'Lessons');

    // ── Sheet 2: chapters summary ─────────────────────────────
    const summaryRows = chapters.map(ch => ({
      id:          ch.id,
      chapter_num: ch.chapter_number ?? '',
      level:       ch.level ?? '',
      author:      ch.author ?? '',
      description: ch.description ?? '',
      label_gh:    ch.label_gh ?? '',
      label_fr:    ch.label_fr ?? '',
      label_en:    ch.label_en ?? '',
      lessons:     ch.lessons?.length ?? 0,
      parts_total: ch.lessons?.reduce((s, l) => s + (l.parts?.length ?? 0), 0) ?? 0,
    }));
    const ws2 = XLSX.utils.json_to_sheet(summaryRows);
    ws2['!cols'] = [{wch:12},{wch:6},{wch:14},{wch:18},{wch:35},
                    {wch:28},{wch:28},{wch:28},{wch:8},{wch:10}];
    XLSX.utils.book_append_sheet(wb, ws2, 'Chapters');

    // Download
    XLSX.writeFile(wb, filename);
  }

  // ── Import ────────────────────────────────────────────────────

  /**
   * Parse an .xlsx file back into a Chapter array.
   * Reads the "Lessons" sheet (flat rows, one per LessonPart).
   * answers_gh/fr/en cells are pipe-delimited strings.
   */
  /**
   * Import from the 4-sheet normalized workbook format:
   *   Chapters  → chapter_id, title_en/fr/gh, description_en/fr/gh, order_index
   *   Lessons   → lesson_id, chapter_id, title_en/fr/gh
   *              (no summary_*, no order_index — lessons are ordered by
   *              natural sort of lesson_id, e.g. "L1" < "L2" < "L10")
   *   Contents  → content_id, lesson_id, content_title_en/fr/gh, body_en/fr/gh
   *              (no content_type, no order_index — parts are ordered by
   *              natural sort of content_id, e.g. "CT001" < "CT002" < "CT010")
   *   Questions → exercise_id, lesson_id, content_id, question_type, correct_answer,
   *               title_en/fr/gh, question_en/fr/gh, options_en/fr/gh (# separated)
   *
   * Contents rows become LessonParts. Questions attach to the matching
   * Contents part (by content_id) if present, otherwise create their own
   * part under the lesson. Options are reordered so the correct answer
   * is always index 0, matching this app's "first answer = correct"
   * convention used elsewhere (see the sample sheet in lesson-list).
   */
  private importNormalizedChapters(wb: XLSX.WorkBook): { chapters: Chapter[]; warnings: string[] } {
    const sheetRows = (name: string): any[] =>
      wb.SheetNames.includes(name)
        ? XLSX.utils.sheet_to_json<any>(wb.Sheets[name], { defval: '' })
        : [];

    const str = (v: any): string => {
      const s = String(v ?? '').trim();
      return (s && s.toLowerCase() !== '(blank)') ? s : '';
    };
    const num = (v: any): number | undefined => {
      const n = Number(v);
      return Number.isFinite(n) ? n : undefined;
    };
    const splitOptions = (v: any): string[] =>
      str(v) ? str(v).split('#').map(x => x.trim()).filter(Boolean) : [];

    const chapterRows  = sheetRows('Chapters');
    const lessonRows   = sheetRows('Lessons');
    const contentRows  = sheetRows('Contents');
    const questionRows = sheetRows('Questions');

    // ── Chapters ────────────────────────────────────────────────
    const chapMap = new Map<string, Chapter>();
    for (const r of chapterRows) {
      const id = str(r.chapter_id);
      if (!id) continue;
      chapMap.set(id, {
        id,
        chapter_number: num(r.order_index),
        label_gh: str(r.title_gh),
        label_fr: str(r.title_fr),
        label_en: str(r.title_en),
        description: str(r.description_en) || str(r.description_fr) || str(r.description_gh) || undefined,
        lessons: [],
      });
    }

    // ── Lessons ─────────────────────────────────────────────────
    // NOTE: no summary_gh/fr/en, no order_index column — ordering is
    // derived from lesson_id itself via natural sort (e.g. "L1" < "L2" < "L10").
    const lessonMap = new Map<string, LessonItem>();
    let skippedLessons = 0;

    for (const r of lessonRows) {
      const id = str(r.lesson_id);
      const chId = str(r.chapter_id);
      if (!id) continue;
      const chapter = chId ? chapMap.get(chId) : undefined;
      if (!chapter) { skippedLessons++; continue; } // orphan lesson — no valid chapter_id

      const lesson: LessonItem = {
        id,
        label_gh: str(r.title_gh),
        label_fr: str(r.title_fr),
        label_en: str(r.title_en),
        parts: [],
      };
      chapter.lessons.push(lesson);
      lessonMap.set(id, lesson);
    }

    // ── Contents → LessonParts ────────────────────────────────────
    // NOTE: no content_type, no order_index column — parts are ordered
    // by natural sort of content_id (e.g. "CT001" < "CT002" < "CT010").
    const partMap = new Map<string, LessonPart>();
    let skippedContents = 0;

    for (const r of contentRows) {
      const id = str(r.content_id);
      const lessonId = str(r.lesson_id);
      if (!id) continue;
      const lesson = lessonMap.get(lessonId);
      if (!lesson) { skippedContents++; continue; }

      const part: LessonPart = {
        id,
        label_gh: str(r.content_title_gh) || undefined,
        label_fr: str(r.content_title_fr) || undefined,
        label_en: str(r.content_title_en) || undefined,
        content_gh: str(r.body_gh),
        content_fr: str(r.body_fr),
        content_en: str(r.body_en),
      };
      lesson.parts.push(part);
      partMap.set(id, part);
    }

    // ── Questions → attach to Contents part, or create their own ──
    let skippedQuestions = 0;
    let qIndex = 0;

    for (const r of questionRows) {
      const lessonId  = str(r.lesson_id);
      const contentId = str(r.content_id);
      const exerciseId = str(r.exercise_id) || `q${++qIndex}`;

      let part = contentId ? partMap.get(contentId) : undefined;

      if (!part) {
        const lesson = lessonMap.get(lessonId);
        if (!lesson) { skippedQuestions++; continue; } // orphan question
        part = { id: exerciseId, content_gh: '', content_fr: '', content_en: '' };
        lesson.parts.push(part);
      }

      part.label_gh = part.label_gh || str(r.title_gh) || undefined;
      part.label_fr = part.label_fr || str(r.title_fr) || undefined;
      part.label_en = part.label_en || str(r.title_en) || undefined;
      part.question_gh = str(r.question_gh) || undefined;
      part.question_fr = str(r.question_fr) || undefined;
      part.question_en = str(r.question_en) || undefined;

      const optGh = splitOptions(r.options_gh);
      const optFr = splitOptions(r.options_fr);
      const optEn = splitOptions(r.options_en);
      const correct = str(r.correct_answer);
      const qType = str(r.question_type).toLowerCase();

      const reorder = (opts: string[]): string[] => {
        if (!opts.length) return correct ? [correct] : [];
        if (qType === 'multiple_choice' && /^[A-Za-z]$/.test(correct)) {
          const idx = correct.toUpperCase().charCodeAt(0) - 65;
          if (idx >= 0 && idx < opts.length) {
            const copy = [...opts];
            const [chosen] = copy.splice(idx, 1);
            return [chosen, ...copy];
          }
        }
        // Short answer / literal match: move matching option to front, else prepend
        const matchIdx = opts.findIndex(o => o === correct);
        if (matchIdx > 0) {
          const copy = [...opts];
          const [chosen] = copy.splice(matchIdx, 1);
          return [chosen, ...copy];
        }
        return opts;
      };

      part.answers_gh = reorder(optGh);
      part.answers_fr = reorder(optFr);
      part.answers_en = reorder(optEn);
    }

    // ── Sort lessons within each chapter, parts within each lesson ──
    for (const chapter of chapMap.values()) {
      chapter.lessons.sort((a, b) => naturalCompare(a.id, b.id));
      for (const lesson of chapter.lessons) {
        lesson.parts.sort((a, b) => naturalCompare(a.id, b.id));
      }
    }

    const warnings: string[] = [];
    if (skippedLessons) {
      warnings.push(
        `${skippedLessons} lesson(s) were skipped because their "chapter_id" column ` +
        `is empty or doesn't match any row in the "Chapters" sheet. Fill in chapter_id ` +
        `for those lessons and re-import to include them.`
      );
    }
    if (skippedContents) {
      warnings.push(`${skippedContents} content row(s) skipped — "lesson_id" is empty or unmatched.`);
    }
    if (skippedQuestions) {
      warnings.push(`${skippedQuestions} question(s) skipped — both "lesson_id" and "content_id" are empty or unmatched.`);
    }
    for (const w of warnings) console.warn('[importChapters]', w);

    if (!chapMap.size) throw new Error('No valid chapters found — check chapter_id column in "Chapters" sheet');
    return { chapters: Array.from(chapMap.values()), warnings };
  }

  async importChapters(file: File): Promise<Chapter[]> {
    const buffer = await file.arrayBuffer();
    const wb     = XLSX.read(buffer, { type: 'array' });

    // Normalized 4-sheet workbook (Chapters + Lessons [+ Contents + Questions])
    if (wb.SheetNames.includes('Chapters') && wb.SheetNames.includes('Lessons')) {
      const { chapters, warnings } = this.importNormalizedChapters(wb);
      // Attach warnings as a non-enumerable property so existing callers that
      // just treat the result as Chapter[] keep working unchanged, while
      // lesson-list.component can read (result as any).importWarnings.
      Object.defineProperty(chapters, 'importWarnings', {
        value: warnings, enumerable: false, writable: false,
      });
      return chapters;
    }

    // Legacy flat single-sheet format — prefer "Lessons" sheet, fall back to first sheet
    const sheetName = wb.SheetNames.includes('Lessons')
      ? 'Lessons'
      : wb.SheetNames[0];
    if (!sheetName) throw new Error('No sheets found in file');

    const ws   = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<any>(ws, { defval: '' });

    if (!rows.length) throw new Error('Sheet is empty');

    // Normalise: accept both "chapter_id" and "Chapter_Id" etc.
    const norm = (r: any, key: string): string => {
      const lk = key.toLowerCase();
      const found = Object.keys(r).find(k => k.toLowerCase() === lk);
      return found ? String(r[found] ?? '').trim() : '';
    };

    const splitPipe = (s: string): string[] =>
      s ? s.split('|').map(x => x.trim()).filter(Boolean) : [];

    const chapMap   = new Map<string, Chapter>();
    const lessonMap = new Map<string, LessonItem>();

    for (const row of rows) {
      const chId = norm(row, 'chapter_id');
      if (!chId) continue;

      // Chapter
      if (!chapMap.has(chId)) {
        chapMap.set(chId, {
          id:             chId,
          chapter_number: Number(norm(row, 'chapter_num')) || undefined,
          level:          (norm(row, 'chapter_level') as any) || undefined,
          author:         norm(row, 'chapter_author') || undefined,
          description:    norm(row, 'chapter_description') || undefined,
          label_gh:       norm(row, 'chapter_gh'),
          label_fr:       norm(row, 'chapter_fr'),
          label_en:       norm(row, 'chapter_en'),
          lessons:        [],
        });
      }
      const chapter = chapMap.get(chId)!;

      // Lesson
      const lessonId  = norm(row, 'lesson_id');
      const lessonKey = `${chId}::${lessonId}`;
      if (lessonId && !lessonMap.has(lessonKey)) {
        const lesson: LessonItem = {
          id:       lessonId,
          label_gh: norm(row, 'lesson_gh'),
          label_fr: norm(row, 'lesson_fr'),
          label_en: norm(row, 'lesson_en'),
          audio:    norm(row, 'lesson_audio') || undefined,
          parts:    [],
        };
        chapter.lessons.push(lesson);
        lessonMap.set(lessonKey, lesson);
      }
      const lesson = lessonMap.get(lessonKey);
      if (!lesson) continue;

      // Part
      const partId = norm(row, 'part_id');
      if (!partId) continue;

      lesson.parts.push({
        id:          partId,
        label_gh:    norm(row, 'part_label_gh') || undefined,
        label_fr:    norm(row, 'part_label_fr') || undefined,
        label_en:    norm(row, 'part_label_en') || undefined,
        audio:       norm(row, 'part_audio') || undefined,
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
}
