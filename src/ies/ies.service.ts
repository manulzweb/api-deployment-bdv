import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateIesDto } from './dto/create-ies.dto.js';
import type { ListIesQueryDto } from './dto/list-ies-query.dto.js';
import type { UpdateIesDto } from './dto/update-ies.dto.js';
import {
  GRADING_MODEL_AVAILABILITY,
  type GradingModelAvailabilityPort,
  IES_AUDIT_LOGGER,
  IES_REPOSITORY,
  IES_TRANSACTION_RUNNER,
  type IesAuditLoggerPort,
  type IesRepositoryPort,
  type TransactionRunnerPort,
} from './ies.ports.js';
import {
  type GradingModelPublishedEvent,
  IES_ESTADOS,
  IES_ROLES,
  type IesEntity,
  type IesEstado,
  type RequestActor,
} from './ies.types.js';
import {
  ensureObjectPayload,
  normalizeContactData,
  normalizeNit,
  normalizeOptionalText,
  normalizeRequiredText,
  validateIesEstado,
} from './ies.validation.js';

const IES_AUDIT_ENTITY = 'ies';

@Injectable()
export class IesService {
  constructor(
    @Inject(IES_REPOSITORY)
    private readonly iesRepository: IesRepositoryPort,
    @Inject(IES_TRANSACTION_RUNNER)
    private readonly transactionRunner: TransactionRunnerPort,
    @Inject(IES_AUDIT_LOGGER)
    private readonly auditLogger: IesAuditLoggerPort,
    @Inject(GRADING_MODEL_AVAILABILITY)
    private readonly gradingModelAvailability: GradingModelAvailabilityPort,
  ) {}

  /**
   * Registers a new IES in BORRADOR state, enforcing unique NIT and transactional audit logging.
   */
  async create(dto: CreateIesDto, actor?: RequestActor): Promise<IesEntity> {
    assertAdminWriteAccess(actor);

    const payload = ensureObjectPayload(dto, 'crear IES');
    const nombre = normalizeRequiredText(payload.nombre, 'nombre');
    const nit = normalizeNit(payload.nit);
    const datosContacto = normalizeContactData(payload.datosContacto) ?? null;

    return this.transactionRunner.run(async (tx) => {
      const existing = await this.iesRepository.findByNit(nit, tx);
      if (existing) {
        throw new ConflictException(
          `Ya existe una IES registrada con el NIT "${nit}".`,
        );
      }

      const created = await this.iesRepository.create(
        {
          nombre,
          nit,
          datosContacto,
          estado: IES_ESTADOS.BORRADOR,
        },
        tx,
      );

      await this.auditLogger.record(
        {
          usuarioId: actor?.id ?? null,
          accion: 'CREATE',
          entidad: IES_AUDIT_ENTITY,
          entidadId: created.id,
          valorAnterior: null,
          valorNuevo: toAuditSnapshot(created),
          fecha: new Date(),
        },
        tx,
      );

      return created;
    });
  }

  /**
   * Lists IES records. When invoked by an OPERADOR_IES, restricts results strictly to their own IES.
   */
  async findAll(
    query: ListIesQueryDto = {},
    actor?: RequestActor,
  ): Promise<IesEntity[]> {
    const estado =
      query.estado !== undefined ? validateIesEstado(query.estado) : undefined;
    const search =
      typeof query.search === 'string' && query.search.trim().length > 0
        ? query.search.trim()
        : undefined;

    if (actor?.role === IES_ROLES.OPERADOR_IES) {
      const ownIesId = requireOperadorIesId(actor);
      const ownIes = await this.iesRepository.findById(ownIesId);
      if (!ownIes) {
        return [];
      }
      if (estado !== undefined && ownIes.estado !== estado) {
        return [];
      }
      if (search && !matchesSearch(ownIes, search)) {
        return [];
      }
      return [ownIes];
    }

    return this.iesRepository.findAll({ estado, search });
  }

  /**
   * Finds a single IES by ID. Enforces IES scope isolation for OPERADOR_IES.
   */
  async findOne(id: string, actor?: RequestActor): Promise<IesEntity> {
    const cleanId = normalizeRequiredText(id, 'id');

    if (actor?.role === IES_ROLES.OPERADOR_IES) {
      const ownIesId = requireOperadorIesId(actor);
      if (ownIesId !== cleanId) {
        throw new ForbiddenException(
          'Un OPERADOR_IES solo puede consultar los datos de su propia IES.',
        );
      }
    }

    const found = await this.iesRepository.findById(cleanId);
    if (!found) {
      throw new NotFoundException(`No existe una IES con id "${cleanId}".`);
    }
    return found;
  }

  /**
   * Updates IES details or state. Blocks manual transition to ACTIVA without a published grading model.
   */
  async update(
    id: string,
    dto: UpdateIesDto,
    actor?: RequestActor,
  ): Promise<IesEntity> {
    assertAdminWriteAccess(actor);

    const cleanId = normalizeRequiredText(id, 'id');
    const payload = ensureObjectPayload(dto, 'actualizar IES');

    const nombre =
      payload.nombre !== undefined
        ? normalizeRequiredText(payload.nombre, 'nombre')
        : undefined;
    const nit =
      payload.nit !== undefined ? normalizeNit(payload.nit) : undefined;
    const datosContacto = normalizeContactData(payload.datosContacto);
    const estado =
      payload.estado !== undefined
        ? validateIesEstado(payload.estado)
        : undefined;
    const motivo = normalizeOptionalText(payload.motivo, 'motivo');

    if (
      nombre === undefined &&
      nit === undefined &&
      datosContacto === undefined &&
      estado === undefined
    ) {
      throw new BadRequestException(
        'Debe proporcionar al menos un campo modificable (nombre, nit, datosContacto o estado).',
      );
    }

    return this.transactionRunner.run(async (tx) => {
      const current = await this.iesRepository.findById(cleanId, tx);
      if (!current) {
        throw new NotFoundException(`No existe una IES con id "${cleanId}".`);
      }

      if (
        nit !== undefined &&
        nit.toLowerCase() !== current.nit.toLowerCase()
      ) {
        const duplicate = await this.iesRepository.findByNit(nit, tx);
        if (duplicate && duplicate.id !== cleanId) {
          throw new ConflictException(
            `Ya existe otra IES registrada con el NIT "${nit}".`,
          );
        }
      }

      if (
        estado === IES_ESTADOS.ACTIVA &&
        current.estado !== IES_ESTADOS.ACTIVA
      ) {
        const hasPublished =
          await this.gradingModelAvailability.hasPublishedModel(cleanId, tx);
        if (!hasPublished) {
          throw new ConflictException(
            'Una IES no puede pasar manualmente a ACTIVA si no posee al menos un modelo de calificación en estado PUBLICADO.',
          );
        }
      }

      const updated = await this.iesRepository.update(
        cleanId,
        {
          nombre,
          nit,
          datosContacto,
          estado,
        },
        tx,
      );

      await this.auditLogger.record(
        {
          usuarioId: actor?.id ?? null,
          accion: resolveUpdateAuditAction(current.estado, updated.estado),
          entidad: IES_AUDIT_ENTITY,
          entidadId: updated.id,
          valorAnterior: toAuditSnapshot(current),
          valorNuevo: toAuditSnapshot(updated),
          motivo: motivo ?? null,
          fecha: new Date(),
        },
        tx,
      );

      return updated;
    });
  }

  /**
   * Handles the internal `grading-model.published` event (HU-BE-03.3) to transition
   * an IES automatically from BORRADOR to ACTIVA in an idempotent and audited way.
   */
  async handleGradingModelPublished(
    event: GradingModelPublishedEvent,
  ): Promise<IesEntity> {
    const iesId = normalizeRequiredText(event.iesId, 'iesId');

    return this.transactionRunner.run(async (tx) => {
      const current = await this.iesRepository.findById(iesId, tx);
      if (!current) {
        throw new NotFoundException(`No existe una IES con id "${iesId}".`);
      }

      if (current.estado !== IES_ESTADOS.BORRADOR) {
        return current;
      }

      const updated = await this.iesRepository.update(
        iesId,
        { estado: IES_ESTADOS.ACTIVA },
        tx,
      );

      await this.auditLogger.record(
        {
          usuarioId: event.usuarioId ?? null,
          accion: 'STATE_CHANGE',
          entidad: IES_AUDIT_ENTITY,
          entidadId: updated.id,
          valorAnterior: toAuditSnapshot(current),
          valorNuevo: toAuditSnapshot(updated),
          motivo: `Activación automática por publicación del modelo ${event.modeloId} (v${event.version}).`,
          fecha: new Date(),
        },
        tx,
      );

      return updated;
    });
  }
}

function assertAdminWriteAccess(actor?: RequestActor): void {
  if (!actor || actor.role === undefined || actor.role === null) {
    return;
  }
  if (actor.role !== IES_ROLES.ADMIN) {
    throw new ForbiddenException(
      'Solo el rol ADMIN puede crear o modificar instituciones de educación superior.',
    );
  }
}

function requireOperadorIesId(actor: RequestActor): string {
  if (!actor.iesId || actor.iesId.trim().length === 0) {
    throw new ForbiddenException(
      'El usuario OPERADOR_IES no tiene una institución (iesId) asignada.',
    );
  }
  return actor.iesId.trim();
}

function matchesSearch(entity: IesEntity, search: string): boolean {
  const normalized = search.toLowerCase();
  return (
    entity.nombre.toLowerCase().includes(normalized) ||
    entity.nit.toLowerCase().includes(normalized)
  );
}

function resolveUpdateAuditAction(
  previousState: IesEstado,
  nextState: IesEstado,
): string {
  return previousState !== nextState ? 'STATE_CHANGE' : 'UPDATE';
}

function toAuditSnapshot(entity: IesEntity): Record<string, unknown> {
  return {
    id: entity.id,
    nombre: entity.nombre,
    nit: entity.nit,
    datosContacto: entity.datosContacto,
    estado: entity.estado,
  };
}
