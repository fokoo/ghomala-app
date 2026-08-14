/**
 * ILiteratureRepository — port for literature CRUD.
 * Adapter: FirestoreLiteratureAdapter
 */
import { Literature } from '../models';

export interface ILiteratureRepository {
  getAll(): Promise<Literature[]>;
  getOne(id: string): Promise<Literature | null>;
  save(item: Literature): Promise<Literature>;
  delete(id: string): Promise<void>;
}
export const LITERATURE_REPOSITORY = 'LITERATURE_REPOSITORY';
