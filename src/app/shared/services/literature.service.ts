import { Injectable, Inject } from '@angular/core';
import { LITERATURE_REPOSITORY, ILiteratureRepository } from '../ports/literature-repository.port';
import { Literature } from '../models';

@Injectable({ providedIn: 'root' })
export class LiteratureService {
  constructor(
    @Inject(LITERATURE_REPOSITORY) private repo: ILiteratureRepository,
  ) {}

  getAll(): Promise<Literature[]>            { return this.repo.getAll(); }
  getOne(id: string): Promise<Literature | null> { return this.repo.getOne(id); }
  save(item: Literature): Promise<Literature> { return this.repo.save(item); }
  delete(id: string): Promise<void>          { return this.repo.delete(id); }
}
