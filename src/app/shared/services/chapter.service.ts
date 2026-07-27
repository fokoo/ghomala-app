import { Injectable, Inject } from '@angular/core';
import { CHAPTER_REPOSITORY, IChapterRepository } from '../ports/chapter-repository.port';
import { Chapter } from '../models';

@Injectable({ providedIn: 'root' })
export class ChapterService {

  constructor(
    @Inject(CHAPTER_REPOSITORY) private repo: IChapterRepository,
  ) {}

  getChapters(): Promise<Chapter[]>                { return this.repo.getChapters(); }
  getChapter(id: string): Promise<Chapter | null>  { return this.repo.getChapter(id); }
  saveChapter(chapter: Chapter): Promise<Chapter>  { return this.repo.saveChapter(chapter); }
  deleteChapter(id: string): Promise<void>         { return this.repo.deleteChapter(id); }

  totalLessons(chapters: Chapter[]): number {
    return chapters.reduce((s, ch) => s + (ch.lessons?.length ?? 0), 0);
  }
}
