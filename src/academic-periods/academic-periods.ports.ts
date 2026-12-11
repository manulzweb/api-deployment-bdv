import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  DateWindow,
  ListPeriodosFilter,
  PeriodoEntity,
  PeriodoEstado,
  PeriodoIesConfigEntity,
} from './academic-periods.types.js';

export const PERIODOS_REPOSITORY = Symbol('PERIODOS_REPOSITORY');
export const PERIODOS_IES_CONFIG_REPOSITORY = Symbol(
  'PERIODOS_IES_CONFIG_REPOSITORY',
);
export const PERIODOS_TRANSACTION_RUNNER = Symbol(
  'PERIODOS_TRANSACTION_RUNNER',
);
export const PERIODOS_AUDIT_LOGGER = Symbol('PERIODOS_AUDIT_LOGGER');
export const PERIODOS_EVENT_EMITTER = Symbol('PERIODOS_EVENT_EMITTER');
export const PERIODOS_IES_EXISTENCE_CHECKER = Symbol(
  'PERIODOS_IES_EXISTENCE_CHECKER',
);

export interface CreatePeriodoRecord {
  codigo: string;
  fechaInicio: Date;
  fechaFin: Date;
  ventanasCargaCortes: DateWindow[];
  ventanasAutorreportes: DateWindow[];
  fechaCierre: Date;
  estado: PeriodoEstado;
}

export interface UpdatePeriodoRecord {
  codigo?: string;
  fechaInicio?: Date;
  fechaFin?: Date;
  ventanasCargaCortes?: DateWindow[];
  ventanasAutorreportes?: DateWindow[];
  fechaCierre?: Date;
  estado?: PeriodoEstado;
}

export interface UpsertPeriodoIesConfigRecord {
  periodoId: string;
  iesId: string;
  fechaLimiteExtendida?: Date | null;
  motivoAmpliacion?: string | null;
  cerrado?: boolean;
  fechaCierreIes?: Date | null;
  motivoCierre?: string | null;
}

export interface PeriodosRepositoryPort {
  create(data: CreatePeriodoRecord, tx?: unknown): Promise<PeriodoEntity>;
  findById(id: string, tx?: unknown): Promise<PeriodoEntity | null>;
  findByCodigo(codigo: string, tx?: unknown): Promise<PeriodoEntity | null>;
  findAll(filter?: ListPeriodosFilter): Promise<PeriodoEntity[]>;
  update(
    id: string,
    data: UpdatePeriodoRecord,
    tx?: unknown,
  ): Promise<PeriodoEntity>;
}

export interface PeriodosIesConfigRepositoryPort {
  findByPeriodoAndIes(
    periodoId: string,
    iesId: string,
    tx?: unknown,
  ): Promise<PeriodoIesConfigEntity | null>;
  upsert(
    data: UpsertPeriodoIesConfigRecord,
    tx?: unknown,
  ): Promise<PeriodoIesConfigEntity>;
}

export interface PeriodTransactionRunnerPort {
  run<T>(work: (tx: unknown) => Promise<T>): Promise<T>;
}

export interface PeriodAuditEntry {
  usuarioId?: string | null;
  accion: string;
  entidad: string;
  entidadId: string;
  valorAnterior?: Record<string, unknown> | null;
  valorNuevo?: Record<string, unknown> | null;
  motivo?: string | null;
  fecha?: Date;
}

export interface PeriodAuditLoggerPort {
  record(entry: PeriodAuditEntry, tx?: unknown): Promise<unknown>;
}

export interface PeriodEventEmitterPort {
  emit(eventName: string, payload: unknown): Promise<void> | void;
}

export interface IesExistenceCheckerPort {
  exists(iesId: string, tx?: unknown): Promise<boolean>;
}

@Injectable()
export class NoopPeriodTransactionRunner implements PeriodTransactionRunnerPort {
  async run<T>(work: (tx: unknown) => Promise<T>): Promise<T> {
    return work(undefined);
  }
}

@Injectable()
export class NoopPeriodAuditLogger implements PeriodAuditLoggerPort {
  async record(_entry: PeriodAuditEntry, _tx?: unknown): Promise<void> {
    return Promise.resolve();
  }
}

@Injectable()
export class NoopPeriodEventEmitter implements PeriodEventEmitterPort {
  emit(_eventName: string, _payload: unknown): void {
    // Interim no-op until EventEmitterModule (@nestjs/event-emitter) is wired.
  }
}

@Injectable()
export class DefaultIesExistenceChecker implements IesExistenceCheckerPort {
  async exists(_iesId: string, _tx?: unknown): Promise<boolean> {
    return true;
  }
}

/**
 * Interim in-memory repository until schema.prisma and DatabaseModule are integrated.
 */
@Injectable()
export class InMemoryPeriodosRepository implements PeriodosRepositoryPort {
  private readonly store = new Map<string, PeriodoEntity>();

  async create(
    data: CreatePeriodoRecord,
    _tx?: unknown,
  ): Promise<PeriodoEntity> {
    const now = new Date();
    const entity: PeriodoEntity = {
      id: randomUUID(),
      codigo: data.codigo,
      fechaInicio: new Date(data.fechaInicio.getTime()),
      fechaFin: new Date(data.fechaFin.getTime()),
      ventanasCargaCortes: cloneWindows(data.ventanasCargaCortes),
      ventanasAutorreportes: cloneWindows(data.ventanasAutorreportes),
      fechaCierre: new Date(data.fechaCierre.getTime()),
      estado: data.estado,
      createdAt: now,
      updatedAt: now,
    };
    this.store.set(entity.id, entity);
    return clonePeriodo(entity);
  }

  async findById(id: string, _tx?: unknown): Promise<PeriodoEntity | null> {
    const found = this.store.get(id);
    return found ? clonePeriodo(found) : null;
  }

  async findByCodigo(
    codigo: string,
    _tx?: unknown,
  ): Promise<PeriodoEntity | null> {
    const normalized = codigo.trim().toLowerCase();
    for (const item of this.store.values()) {
      if (item.codigo.trim().toLowerCase() === normalized) {
        return clonePeriodo(item);
      }
    }
    return null;
  }

  async findAll(filter: ListPeriodosFilter = {}): Promise<PeriodoEntity[]> {
    const search = filter.search?.trim().toLowerCase();
    return Array.from(this.store.values())
      .filter((item) => {
        if (filter.estado !== undefined && item.estado !== filter.estado) {
          return false;
        }
        if (search && search.length > 0) {
          if (!item.codigo.toLowerCase().includes(search)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => b.fechaInicio.getTime() - a.fechaInicio.getTime())
      .map((item) => clonePeriodo(item));
  }

  async update(
    id: string,
    data: UpdatePeriodoRecord,
    _tx?: unknown,
  ): Promise<PeriodoEntity> {
    const existing = this.store.get(id);
    if (!existing) {
      throw new Error(`Periodo ${id} not found in InMemoryPeriodosRepository`);
    }

    const updated: PeriodoEntity = {
      ...existing,
      codigo: data.codigo ?? existing.codigo,
      fechaInicio: data.fechaInicio
        ? new Date(data.fechaInicio.getTime())
        : existing.fechaInicio,
      fechaFin: data.fechaFin
        ? new Date(data.fechaFin.getTime())
        : existing.fechaFin,
      ventanasCargaCortes:
        data.ventanasCargaCortes !== undefined
          ? cloneWindows(data.ventanasCargaCortes)
          : cloneWindows(existing.ventanasCargaCortes),
      ventanasAutorreportes:
        data.ventanasAutorreportes !== undefined
          ? cloneWindows(data.ventanasAutorreportes)
          : cloneWindows(existing.ventanasAutorreportes),
      fechaCierre: data.fechaCierre
        ? new Date(data.fechaCierre.getTime())
        : existing.fechaCierre,
      estado: data.estado ?? existing.estado,
      updatedAt: new Date(),
    };

    this.store.set(id, updated);
    return clonePeriodo(updated);
  }
}

/**
 * Interim in-memory repository for `periodos_ies_config`.
 */
@Injectable()
export class InMemoryPeriodosIesConfigRepository implements PeriodosIesConfigRepositoryPort {
  private readonly store = new Map<string, PeriodoIesConfigEntity>();

  async findByPeriodoAndIes(
    periodoId: string,
    iesId: string,
    _tx?: unknown,
  ): Promise<PeriodoIesConfigEntity | null> {
    const found = this.store.get(buildCompositeKey(periodoId, iesId));
    return found ? cloneConfig(found) : null;
  }

  async upsert(
    data: UpsertPeriodoIesConfigRecord,
    _tx?: unknown,
  ): Promise<PeriodoIesConfigEntity> {
    const key = buildCompositeKey(data.periodoId, data.iesId);
    const existing = this.store.get(key);
    const now = new Date();

    const entity: PeriodoIesConfigEntity = existing
      ? {
          ...existing,
          fechaLimiteExtendida:
            data.fechaLimiteExtendida !== undefined
              ? cloneNullableDate(data.fechaLimiteExtendida)
              : existing.fechaLimiteExtendida,
          motivoAmpliacion:
            data.motivoAmpliacion !== undefined
              ? data.motivoAmpliacion
              : existing.motivoAmpliacion,
          cerrado: data.cerrado ?? existing.cerrado,
          fechaCierreIes:
            data.fechaCierreIes !== undefined
              ? cloneNullableDate(data.fechaCierreIes)
              : existing.fechaCierreIes,
          motivoCierre:
            data.motivoCierre !== undefined
              ? data.motivoCierre
              : existing.motivoCierre,
          updatedAt: now,
        }
      : {
          id: randomUUID(),
          periodoId: data.periodoId,
          iesId: data.iesId,
          fechaLimiteExtendida: cloneNullableDate(
            data.fechaLimiteExtendida ?? null,
          ),
          motivoAmpliacion: data.motivoAmpliacion ?? null,
          cerrado: data.cerrado ?? false,
          fechaCierreIes: cloneNullableDate(data.fechaCierreIes ?? null),
          motivoCierre: data.motivoCierre ?? null,
          createdAt: now,
          updatedAt: now,
        };

    this.store.set(key, entity);
    return cloneConfig(entity);
  }
}

function buildCompositeKey(periodoId: string, iesId: string): string {
  return `${periodoId}::${iesId}`;
}

function cloneWindows(windows: DateWindow[]): DateWindow[] {
  return windows.map((win) => ({
    ...win,
    fechaInicio: new Date(win.fechaInicio.getTime()),
    fechaFin: new Date(win.fechaFin.getTime()),
  }));
}

function clonePeriodo(entity: PeriodoEntity): PeriodoEntity {
  return {
    ...entity,
    fechaInicio: new Date(entity.fechaInicio.getTime()),
    fechaFin: new Date(entity.fechaFin.getTime()),
    ventanasCargaCortes: cloneWindows(entity.ventanasCargaCortes),
    ventanasAutorreportes: cloneWindows(entity.ventanasAutorreportes),
    fechaCierre: new Date(entity.fechaCierre.getTime()),
    createdAt: new Date(entity.createdAt.getTime()),
    updatedAt: new Date(entity.updatedAt.getTime()),
  };
}

function cloneNullableDate(value: Date | null): Date | null {
  return value ? new Date(value.getTime()) : null;
}

function cloneConfig(entity: PeriodoIesConfigEntity): PeriodoIesConfigEntity {
  return {
    ...entity,
    fechaLimiteExtendida: cloneNullableDate(entity.fechaLimiteExtendida),
    fechaCierreIes: cloneNullableDate(entity.fechaCierreIes),
    createdAt: new Date(entity.createdAt.getTime()),
    updatedAt: new Date(entity.updatedAt.getTime()),
  };
}
