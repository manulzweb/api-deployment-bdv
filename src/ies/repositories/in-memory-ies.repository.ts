import { Injectable } from '@nestjs/common';
import { InMemoryStore } from '../../common/persistence/in-memory-store.js';
import type { Ies } from '../ies.types.js';
import {
  IesRepository,
  type IesFilter,
  type NewIes,
} from './ies.repository.js';

/** Interim repository until the `ies` table exists in the Prisma schema. */
@Injectable()
export class InMemoryIesRepository extends IesRepository {
  private readonly store = new InMemoryStore<Ies>();

  async create(data: NewIes): Promise<Ies> {
    return this.store.insert(data);
  }

  async findById(id: string): Promise<Ies | null> {
    return this.store.find((ies) => ies.id === id);
  }

  async findByNit(nit: string): Promise<Ies | null> {
    return this.store.find(
      (ies) => ies.nit.toLowerCase() === nit.toLowerCase(),
    );
  }

  async findAll({ id, estado, search }: IesFilter): Promise<Ies[]> {
    const text = search?.toLowerCase() ?? '';

    return this.store
      .filter(
        (ies) =>
          (id === undefined || ies.id === id) &&
          (estado === undefined || ies.estado === estado) &&
          [ies.nombre, ies.nit].some((value) =>
            value.toLowerCase().includes(text),
          ),
      )
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
  }

  async update(id: string, changes: Partial<NewIes>): Promise<Ies> {
    return this.store.update(id, changes);
  }
}
