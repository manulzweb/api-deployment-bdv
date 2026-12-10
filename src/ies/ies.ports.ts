import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  IesContactData,
  IesEntity,
  IesEstado,
  ListIesFilter,
} from './ies.types.js';

export const IES_REPOSITORY = Symbol('IES_REPOSITORY');
export const IES_TRANSACTION_RUNNER = Symbol('IES_TRANSACTION_RUNNER');
export const IES_AUDIT_LOGGER = Symbol('IES_AUDIT_LOGGER');
export const GRADING_MODEL_AVAILABILITY = Symbol('GRADING_MODEL_AVAILABILITY');

export interface CreateIesRecord {
  nombre: string;
  nit: string;
  datosContacto: IesContactData | null;
  estado: IesEstado;
}

export interface UpdateIesRecord {
  nombre?: string;
  nit?: string;
  datosContacto?: IesContactData | null;
  estado?: IesEstado;
}

export interface IesRepositoryPort {
  create(data: CreateIesRecord, tx?: unknown): Promise<IesEntity>;
  findById(id: string, tx?: unknown): Promise<IesEntity | null>;
  findByNit(nit: string, tx?: unknown): Promise<IesEntity | null>;
  findAll(filter?: ListIesFilter): Promise<IesEntity[]>;
  update(id: string, data: UpdateIesRecord, tx?: unknown): Promise<IesEntity>;
}

export interface TransactionRunnerPort {
  run<T>(work: (tx: unknown) => Promise<T>): Promise<T>;
}

export interface IesAuditEntry {
  usuarioId?: string | null;
  accion: string;
  entidad: string;
  entidadId: string;
  valorAnterior?: Record<string, unknown> | null;
  valorNuevo?: Record<string, unknown> | null;
  motivo?: string | null;
  fecha?: Date;
}

export interface IesAuditLoggerPort {
  record(entry: IesAuditEntry, tx?: unknown): Promise<unknown>;
}

export interface GradingModelAvailabilityPort {
  hasPublishedModel(iesId: string, tx?: unknown): Promise<boolean>;
}

@Injectable()
export class NoopTransactionRunner implements TransactionRunnerPort {
  async run<T>(work: (tx: unknown) => Promise<T>): Promise<T> {
    return work(undefined);
  }
}

@Injectable()
export class NoopIesAuditLogger implements IesAuditLoggerPort {
  async record(_entry: IesAuditEntry, _tx?: unknown): Promise<void> {
    return Promise.resolve();
  }
}

@Injectable()
export class DefaultGradingModelAvailability implements GradingModelAvailabilityPort {
  async hasPublishedModel(_iesId: string, _tx?: unknown): Promise<boolean> {
    return false;
  }
}

/**
 * Interim in-memory repository until schema.prisma and DatabaseModule are integrated.
 */
@Injectable()
export class InMemoryIesRepository implements IesRepositoryPort {
  private readonly store = new Map<string, IesEntity>();

  async create(data: CreateIesRecord, _tx?: unknown): Promise<IesEntity> {
    const now = new Date();
    const entity: IesEntity = {
      id: randomUUID(),
      nombre: data.nombre,
      nit: data.nit,
      datosContacto: cloneContact(data.datosContacto),
      estado: data.estado,
      createdAt: now,
      updatedAt: now,
    };
    this.store.set(entity.id, entity);
    return cloneEntity(entity);
  }

  async findById(id: string, _tx?: unknown): Promise<IesEntity | null> {
    const found = this.store.get(id);
    return found ? cloneEntity(found) : null;
  }

  async findByNit(nit: string, _tx?: unknown): Promise<IesEntity | null> {
    const normalized = normalizeKey(nit);
    for (const item of this.store.values()) {
      if (normalizeKey(item.nit) === normalized) {
        return cloneEntity(item);
      }
    }
    return null;
  }

  async findAll(filter: ListIesFilter = {}): Promise<IesEntity[]> {
    const search = filter.search?.trim().toLowerCase();
    return Array.from(this.store.values())
      .filter((item) => {
        if (filter.estado !== undefined && item.estado !== filter.estado) {
          return false;
        }
        if (search && search.length > 0) {
          const matchesName = item.nombre.toLowerCase().includes(search);
          const matchesNit = item.nit.toLowerCase().includes(search);
          if (!matchesName && !matchesNit) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
      .map((item) => cloneEntity(item));
  }

  async update(
    id: string,
    data: UpdateIesRecord,
    _tx?: unknown,
  ): Promise<IesEntity> {
    const existing = this.store.get(id);
    if (!existing) {
      throw new Error(`IES ${id} not found in InMemoryIesRepository`);
    }

    const updated: IesEntity = {
      ...existing,
      nombre: data.nombre ?? existing.nombre,
      nit: data.nit ?? existing.nit,
      datosContacto:
        data.datosContacto !== undefined
          ? cloneContact(data.datosContacto)
          : cloneContact(existing.datosContacto),
      estado: data.estado ?? existing.estado,
      updatedAt: new Date(),
    };

    this.store.set(id, updated);
    return cloneEntity(updated);
  }
}

function normalizeKey(nit: string): string {
  return nit.trim().toLowerCase();
}

function cloneContact(contact: IesContactData | null): IesContactData | null {
  return contact ? { ...contact } : null;
}

function cloneEntity(entity: IesEntity): IesEntity {
  return {
    ...entity,
    datosContacto: cloneContact(entity.datosContacto),
    createdAt: new Date(entity.createdAt.getTime()),
    updatedAt: new Date(entity.updatedAt.getTime()),
  };
}
