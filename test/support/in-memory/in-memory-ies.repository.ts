import { Injectable } from '@nestjs/common';
import { InMemoryStore } from './in-memory-store.js';
import type { Ies } from '../../../src/modules/ies/ies.types.js';
import {
  IesRepository,
  type IesFilter,
  type NewIes,
} from '../../../src/modules/ies/repositories/ies.repository.js';

/** In-memory repository for the unit and e2e tests, which run without a database. */
@Injectable()
export class InMemoryIesRepository extends IesRepository {
  private readonly store = new InMemoryStore<Ies>();

  async create(data: NewIes): Promise<Ies> {
    return this.store.insert(data);
  }

  async findById(id: string): Promise<Ies | null> {
    return this.store.find((ies) => ies.id === id);
  }

  async findByNit(taxId: string): Promise<Ies | null> {
    return this.store.find(
      (ies) => ies.taxId.toLowerCase() === taxId.toLowerCase(),
    );
  }

  async findAll({ id, status, search }: IesFilter): Promise<Ies[]> {
    const text = search?.toLowerCase() ?? '';

    return this.store
      .filter(
        (ies) =>
          (id === undefined || ies.id === id) &&
          (status === undefined || ies.status === status) &&
          [ies.name, ies.taxId].some((value) =>
            value.toLowerCase().includes(text),
          ),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async update(id: string, changes: Partial<NewIes>): Promise<Ies> {
    return this.store.update(id, changes);
  }
}
