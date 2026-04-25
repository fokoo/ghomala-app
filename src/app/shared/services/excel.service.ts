import { Injectable } from '@angular/core';
import { Chapter, LessonItem, LessonPart } from '../models';

@Injectable({ providedIn: 'root' })
export class ExcelService {

  /** Export all chapters/lessons to an .xlsx file using ExcelJS */
  async exportChapters(chapters: Chapter[], filename = 'lessons-export.xlsx'): Promise<void> {
    // Dynamic import — ExcelJS is large, only load when needed
    const ExcelJS = await import('exceljs');
    const wb = new ExcelJS.Workbook();
    wb.creator  = "Ghomala' Admin";
    wb.created  = new Date();

    // ── Sheet 1: flat lessons table ───────────────────────────
    const ws = wb.addWorksheet('Lessons', { views: [{ state: 'frozen', ySplit: 1 }] });

    ws.columns = [
      { header: 'chapter_id',    key: 'chapter_id',    width: 12 },
      { header: 'chapter_gh',    key: 'chapter_gh',    width: 28 },
      { header: 'chapter_fr',    key: 'chapter_fr',    width: 28 },
      { header: 'chapter_en',    key: 'chapter_en',    width: 28 },
      { header: 'lesson_id',     key: 'lesson_id',     width: 12 },
      { header: 'lesson_gh',     key: 'lesson_gh',     width: 28 },
      { header: 'lesson_fr',     key: 'lesson_fr',     width: 28 },
      { header: 'lesson_en',     key: 'lesson_en',     width: 28 },
      { header: 'part_id',       key: 'part_id',       width: 10 },
      { header: 'part_gh',       key: 'part_gh',       width: 28 },
      { header: 'part_fr',       key: 'part_fr',       width: 28 },
      { header: 'part_en',       key: 'part_en',       width: 28 },
      { header: 'content_gh',    key: 'content_gh',    width: 50 },
      { header: 'content_fr',    key: 'content_fr',    width: 50 },
      { header: 'content_en',    key: 'content_en',    width: 50 },
      { header: 'question_gh',   key: 'question_gh',   width: 40 },
      { header: 'question_fr',   key: 'question_fr',   width: 40 },
      { header: 'question_en',   key: 'question_en',   width: 40 },
      { header: 'answers_gh',    key: 'answers_gh',    width: 30 },
      { header: 'answers_fr',    key: 'answers_fr',    width: 30 },
      { header: 'answers_en',    key: 'answers_en',    width: 30 },
    ];

    // Style header row
    const headerRow = ws.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB5621A' } };
    headerRow.alignment = { vertical: 'middle', wrapText: true };
    headerRow.height = 22;

    for (const ch of chapters) {
      for (const lesson of (ch.lessons ?? [])) {
        for (const part of (lesson.parts ?? [])) {
          ws.addRow({
            chapter_id: ch.id,
            chapter_gh: ch.label_gh,
            chapter_fr: ch.label_fr,
            chapter_en: ch.label_en,
            lesson_id:  lesson.id,
            lesson_gh:  lesson.label_gh,
            lesson_fr:  lesson.label_fr,
            lesson_en:  lesson.label_en,
            part_id:    part.id,
            part_gh:    part.label_gh,
            part_fr:    part.label_fr,
            part_en:    part.label_en,
            content_gh: part.content_gh,
            content_fr: part.content_fr,
            content_en: part.content_en,
            question_gh: part.question_gh ?? '',
            question_fr: part.question_fr ?? '',
            question_en: part.question_en ?? '',
            answers_gh: (part.answers_gh ?? []).join(' | '),
            answers_fr: (part.answers_fr ?? []).join(' | '),
            answers_en: (part.answers_en ?? []).join(' | '),
          });
        }
      }
    }

    // Zebra rows
    ws.eachRow((row, i) => {
      if (i === 1) return;
      const fill = i % 2 === 0
        ? { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFF5F0EB' } }
        : { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFFFFFFF' } };
      row.eachCell(cell => {
        cell.fill      = fill;
        cell.alignment = { vertical: 'top', wrapText: true };
      });
    });

    // ── Sheet 2: chapters summary ─────────────────────────────
    const ws2 = wb.addWorksheet('Chapters');
    ws2.columns = [
      { header: 'id',          key: 'id',       width: 12 },
      { header: 'label_gh',    key: 'label_gh', width: 32 },
      { header: 'label_fr',    key: 'label_fr', width: 32 },
      { header: 'label_en',    key: 'label_en', width: 32 },
      { header: 'lessons',     key: 'lessons',  width: 10 },
      { header: 'parts_total', key: 'parts',    width: 12 },
    ];
    const hr2 = ws2.getRow(1);
    hr2.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    hr2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB5621A' } };

    for (const ch of chapters) {
      const partsTotal = (ch.lessons ?? []).reduce((s, l) => s + (l.parts?.length ?? 0), 0);
      ws2.addRow({
        id:       ch.id,
        label_gh: ch.label_gh,
        label_fr: ch.label_fr,
        label_en: ch.label_en,
        lessons:  ch.lessons?.length ?? 0,
        parts:    partsTotal,
      });
    }

    // Download
    const buffer = await wb.xlsx.writeBuffer();
    const blob   = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a   = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}
