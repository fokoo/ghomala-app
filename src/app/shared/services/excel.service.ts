import { Injectable } from '@angular/core';
import * as XLSX from 'xlsx';
import { Chapter, LessonItem, LessonPart } from '../models';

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
  async importChapters(file: File): Promise<Chapter[]> {
    const buffer = await file.arrayBuffer();
    const wb     = XLSX.read(buffer, { type: 'array' });

    // Prefer "Lessons" sheet, fall back to first sheet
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
