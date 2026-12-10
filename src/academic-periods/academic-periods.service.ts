import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  ClosePeriodoDto,
  ReopenPeriodoDto,
} from './dto/close-reopen-periodo.dto.js';
import type { CreatePeriodoDto } from './dto/create-periodo.dto.js';
import type { ExtendDeadlineDto } from './dto/extend-deadline.dto.js';
import type { ListPeriodosQueryDto } from './dto/list-periodos-query.dto.js';
import type { UpdatePeriodoDto } from './dto/update-periodo.dto.js';
import {
  DefaultIesExistenceChecker,
  type IesExistenceCheckerPort,
  PERIODOS_AUDIT_LOGGER,
  PERIODOS_EVENT_EMITTER,
  PERIODOS_IES_CONFIG_REPOSITORY,
  PERIODOS_IES_EXISTENCE_CHECKER,
  PERIODOS_REPOSITORY,
  PERIODOS_TRANSACTION_RUNNER,
  type PeriodAuditLoggerPort,
  type PeriodEventEmitterPort,
  type PeriodTransactionRunnerPort,
  type PeriodosIesConfigRepositoryPort,
  type PeriodosRepositoryPort,
} from './academic-periods.ports.js';
import {
  ACADEMIC_PERIOD_OPENED_EVENT,
  type AcademicPeriodOpenedEvent,
  PERIOD_ROLES,
  PERIODO_ESTADOS,
  type PeriodRequestActor,
  type PeriodoEntity,
  type PeriodoIesConfigEntity,
} from './academic-periods.types.js';
import {
  ensureObjectPayload,
  normalizeOptionalText,
  normalizeRequiredText,
  parseDateWindows,
  parseRequiredDate,
  validateChronologicalCoherence,
  validatePeriodoEstado,
} from './academic-periods.validation.js';

const PERIODO_AUDIT_ENTITY = 'periodos';
const PERIODO_IES_CONFIG_AUDIT_ENTITY = 'periodos_ies_config';

@Injectable()
export class AcademicPeriodsService {
  constructor(
    @Inject(PERIODOS_REPOSITORY)
    private readonly periodosRepository: PeriodosRepositoryPort,
    @Inject(PERIODOS_IES_CONFIG_REPOSITORY)
    private readonly periodosIesConfigRepository: PeriodosIesConfigRepositoryPort,
    @Inject(PERIODOS_TRANSACTION_RUNNER)
    private readonly transactionRunner: PeriodTransactionRunnerPort,
    @Inject(PERIODOS_AUDIT_LOGGER)
    private readonly auditLogger: PeriodAuditLoggerPort,
    @Inject(PERIODOS_EVENT_EMITTER)
    private readonly eventEmitter: PeriodEventEmitterPort,
    @Inject(PERIODOS_IES_EXISTENCE_CHECKER)
    private readonly iesExistenceChecker: IesExistenceCheckerPort = new DefaultIesExistenceChecker(),
  ) {}

  /**
   * Creates a new academic period in PROGRAMADO state validating unique codigo and chronological dates.
   */
  async create(
    dto: CreatePeriodoDto,
    actor?: PeriodRequestActor,
  ): Promise<PeriodoEntity> {
    assertAdminAccess(actor);

    const payload = ensureObjectPayload(dto, 'crear periodo académico');
    const codigo = normalizeRequiredText(payload.codigo, 'codigo');
    const fechaInicio = parseRequiredDate(payload.fechaInicio, 'fechaInicio');
    const fechaFin = parseRequiredDate(payload.fechaFin, 'fechaFin');
    const fechaCierre = parseRequiredDate(payload.fechaCierre, 'fechaCierre');
    const ventanasCargaCortes = parseDateWindows(
      payload.ventanasCargaCortes,
      'ventanasCargaCortes',
    );
    const ventanasAutorreportes = parseDateWindows(
      payload.ventanasAutorreportes,
      'ventanasAutorreportes',
    );

    validateChronologicalCoherence({
      fechaInicio,
      fechaFin,
      fechaCierre,
      ventanasCargaCortes,
      ventanasAutorreportes,
    });

    return this.transactionRunner.run(async (tx) => {
      const existing = await this.periodosRepository.findByCodigo(codigo, tx);
      if (existing) {
        throw new ConflictException(
          `Ya existe un periodo académico con el código "${codigo}".`,
        );
      }

      const created = await this.periodosRepository.create(
        {
          codigo,
          fechaInicio,
          fechaFin,
          ventanasCargaCortes,
          ventanasAutorreportes,
          fechaCierre,
          estado: PERIODO_ESTADOS.PROGRAMADO,
        },
        tx,
      );

      await this.auditLogger.record(
        {
          usuarioId: actor?.id ?? null,
          accion: 'CREATE',
          entidad: PERIODO_AUDIT_ENTITY,
          entidadId: created.id,
          valorAnterior: null,
          valorNuevo: toPeriodoAuditSnapshot(created),
          fecha: new Date(),
        },
        tx,
      );

      return created;
    });
  }

  /**
   * Lists academic periods with optional estado and search filters.
   */
  async findAll(query: ListPeriodosQueryDto = {}): Promise<PeriodoEntity[]> {
    const estado =
      query.estado !== undefined
        ? validatePeriodoEstado(query.estado)
        : undefined;
    const search =
      typeof query.search === 'string' && query.search.trim().length > 0
        ? query.search.trim()
        : undefined;

    return this.periodosRepository.findAll({ estado, search });
  }

  /**
   * Finds an academic period by ID or throws 404.
   */
  async findOne(id: string): Promise<PeriodoEntity> {
    const cleanId = normalizeRequiredText(id, 'id');
    const found = await this.periodosRepository.findById(cleanId);
    if (!found) {
      throw new NotFoundException(
        `No existe un periodo académico con id "${cleanId}".`,
      );
    }
    return found;
  }

  /**
   * Updates an academic period. Blocks structural date modifications when CERRADO.
   */
  async update(
    id: string,
    dto: UpdatePeriodoDto,
    actor?: PeriodRequestActor,
  ): Promise<PeriodoEntity> {
    assertAdminAccess(actor);

    const cleanId = normalizeRequiredText(id, 'id');
    const payload = ensureObjectPayload(dto, 'actualizar periodo académico');

    if (payload.estado !== undefined) {
      throw new BadRequestException(
        'El estado del periodo solo puede cambiarse mediante los endpoints /abrir, /cerrar o /reabrir.',
      );
    }

    const codigo =
      payload.codigo !== undefined
        ? normalizeRequiredText(payload.codigo, 'codigo')
        : undefined;
    const fechaInicio =
      payload.fechaInicio !== undefined
        ? parseRequiredDate(payload.fechaInicio, 'fechaInicio')
        : undefined;
    const fechaFin =
      payload.fechaFin !== undefined
        ? parseRequiredDate(payload.fechaFin, 'fechaFin')
        : undefined;
    const fechaCierre =
      payload.fechaCierre !== undefined
        ? parseRequiredDate(payload.fechaCierre, 'fechaCierre')
        : undefined;
    const ventanasCargaCortes =
      payload.ventanasCargaCortes !== undefined
        ? parseDateWindows(payload.ventanasCargaCortes, 'ventanasCargaCortes')
        : undefined;
    const ventanasAutorreportes =
      payload.ventanasAutorreportes !== undefined
        ? parseDateWindows(
            payload.ventanasAutorreportes,
            'ventanasAutorreportes',
          )
        : undefined;
    const motivo = normalizeOptionalText(payload.motivo, 'motivo');

    const editsStructuralDates =
      fechaInicio !== undefined ||
      fechaFin !== undefined ||
      fechaCierre !== undefined ||
      ventanasCargaCortes !== undefined ||
      ventanasAutorreportes !== undefined;

    if (codigo === undefined && !editsStructuralDates) {
      throw new BadRequestException(
        'Debe proporcionar al menos un campo modificable para actualizar el periodo.',
      );
    }

    return this.transactionRunner.run(async (tx) => {
      const current = await this.periodosRepository.findById(cleanId, tx);
      if (!current) {
        throw new NotFoundException(
          `No existe un periodo académico con id "${cleanId}".`,
        );
      }

      if (current.estado === PERIODO_ESTADOS.CERRADO && editsStructuralDates) {
        throw new ConflictException(
          'Un periodo en estado CERRADO no permite editar fechas estructurales sin reapertura autorizada.',
        );
      }

      if (
        codigo !== undefined &&
        codigo.toLowerCase() !== current.codigo.toLowerCase()
      ) {
        const duplicate = await this.periodosRepository.findByCodigo(
          codigo,
          tx,
        );
        if (duplicate && duplicate.id !== cleanId) {
          throw new ConflictException(
            `Ya existe otro periodo académico con el código "${codigo}".`,
          );
        }
      }

      const nextFechaInicio = fechaInicio ?? current.fechaInicio;
      const nextFechaFin = fechaFin ?? current.fechaFin;
      const nextFechaCierre = fechaCierre ?? current.fechaCierre;
      const nextCortes = ventanasCargaCortes ?? current.ventanasCargaCortes;
      const nextAutorreportes =
        ventanasAutorreportes ?? current.ventanasAutorreportes;

      validateChronologicalCoherence({
        fechaInicio: nextFechaInicio,
        fechaFin: nextFechaFin,
        fechaCierre: nextFechaCierre,
        ventanasCargaCortes: nextCortes,
        ventanasAutorreportes: nextAutorreportes,
      });

      const updated = await this.periodosRepository.update(
        cleanId,
        {
          codigo,
          fechaInicio,
          fechaFin,
          ventanasCargaCortes,
          ventanasAutorreportes,
          fechaCierre,
        },
        tx,
      );

      await this.auditLogger.record(
        {
          usuarioId: actor?.id ?? null,
          accion: 'UPDATE',
          entidad: PERIODO_AUDIT_ENTITY,
          entidadId: updated.id,
          valorAnterior: toPeriodoAuditSnapshot(current),
          valorNuevo: toPeriodoAuditSnapshot(updated),
          motivo: motivo ?? null,
          fecha: new Date(),
        },
        tx,
      );

      return updated;
    });
  }

  /**
   * Opens a PROGRAMADO period, logs to bitácora, and emits `academic-period.opened`.
   */
  async open(id: string, actor?: PeriodRequestActor): Promise<PeriodoEntity> {
    assertAdminAccess(actor);
    const cleanId = normalizeRequiredText(id, 'id');

    const opened = await this.transactionRunner.run(async (tx) => {
      const current = await this.periodosRepository.findById(cleanId, tx);
      if (!current) {
        throw new NotFoundException(
          `No existe un periodo académico con id "${cleanId}".`,
        );
      }
      if (current.estado !== PERIODO_ESTADOS.PROGRAMADO) {
        throw new ConflictException(
          `Solo se puede abrir un periodo en estado PROGRAMADO (estado actual: ${current.estado}).`,
        );
      }

      const updated = await this.periodosRepository.update(
        cleanId,
        { estado: PERIODO_ESTADOS.ABIERTO },
        tx,
      );

      await this.auditLogger.record(
        {
          usuarioId: actor?.id ?? null,
          accion: 'OPEN',
          entidad: PERIODO_AUDIT_ENTITY,
          entidadId: updated.id,
          valorAnterior: toPeriodoAuditSnapshot(current),
          valorNuevo: toPeriodoAuditSnapshot(updated),
          fecha: new Date(),
        },
        tx,
      );

      return updated;
    });

    const eventPayload: AcademicPeriodOpenedEvent = {
      periodoId: opened.id,
      codigo: opened.codigo,
      usuarioId: actor?.id ?? null,
      openedAt: new Date(),
    };
    await this.eventEmitter.emit(ACADEMIC_PERIOD_OPENED_EVENT, eventPayload);

    return opened;
  }

  /**
   * Extends the grade-submission deadline for a specific IES with mandatory motivo.
   */
  async extendDeadline(
    periodoId: string,
    iesId: string,
    dto: ExtendDeadlineDto,
    actor?: PeriodRequestActor,
  ): Promise<PeriodoIesConfigEntity> {
    assertAdminAccess(actor);

    const cleanPeriodoId = normalizeRequiredText(periodoId, 'periodoId');
    const cleanIesId = normalizeRequiredText(iesId, 'iesId');
    const payload = ensureObjectPayload(dto, 'ampliar plazo por IES');
    const nuevaFechaLimite = parseRequiredDate(
      payload.nuevaFechaLimite,
      'nuevaFechaLimite',
    );
    const motivo = normalizeRequiredText(payload.motivo, 'motivo');

    return this.transactionRunner.run(async (tx) => {
      const iesExists = await this.iesExistenceChecker.exists(cleanIesId, tx);
      if (!iesExists) {
        throw new NotFoundException(
          `No existe una IES con id "${cleanIesId}".`,
        );
      }

      const periodo = await this.periodosRepository.findById(
        cleanPeriodoId,
        tx,
      );
      if (!periodo) {
        throw new NotFoundException(
          `No existe un periodo académico con id "${cleanPeriodoId}".`,
        );
      }

      if (periodo.estado === PERIODO_ESTADOS.CERRADO) {
        throw new ConflictException(
          'No se puede ampliar el plazo de un periodo cerrado globalmente; debe reabrirlo primero.',
        );
      }

      const existingConfig =
        await this.periodosIesConfigRepository.findByPeriodoAndIes(
          cleanPeriodoId,
          cleanIesId,
          tx,
        );

      if (existingConfig?.cerrado) {
        throw new ConflictException(
          'La IES ya cerró este periodo; no es posible ampliar su plazo.',
        );
      }

      const currentDeadline = resolveEffectiveDeadline(periodo, existingConfig);
      if (nuevaFechaLimite.getTime() <= currentDeadline.getTime()) {
        throw new BadRequestException(
          'nuevaFechaLimite debe ser estrictamente posterior a la fecha límite actual del periodo para la IES.',
        );
      }

      const saved = await this.periodosIesConfigRepository.upsert(
        {
          periodoId: cleanPeriodoId,
          iesId: cleanIesId,
          fechaLimiteExtendida: nuevaFechaLimite,
          motivoAmpliacion: motivo,
        },
        tx,
      );

      await this.auditLogger.record(
        {
          usuarioId: actor?.id ?? null,
          accion: 'EXTEND_DEADLINE',
          entidad: PERIODO_IES_CONFIG_AUDIT_ENTITY,
          entidadId: saved.id,
          valorAnterior: existingConfig
            ? toConfigAuditSnapshot(existingConfig)
            : null,
          valorNuevo: toConfigAuditSnapshot(saved),
          motivo,
          fecha: new Date(),
        },
        tx,
      );

      return saved;
    });
  }

  /**
   * Globally closes an open academic period and records the event in bitácora.
   */
  async closeGlobal(
    id: string,
    dto: ClosePeriodoDto = {},
    actor?: PeriodRequestActor,
  ): Promise<PeriodoEntity> {
    assertAdminAccess(actor);

    const cleanId = normalizeRequiredText(id, 'id');
    const payload = dto ? ensureObjectPayload(dto, 'cerrar periodo') : {};
    const motivo = normalizeOptionalText(payload.motivo, 'motivo') ?? null;

    return this.transactionRunner.run(async (tx) => {
      const current = await this.periodosRepository.findById(cleanId, tx);
      if (!current) {
        throw new NotFoundException(
          `No existe un periodo académico con id "${cleanId}".`,
        );
      }
      if (current.estado !== PERIODO_ESTADOS.ABIERTO) {
        throw new ConflictException(
          `Solo se puede cerrar un periodo en estado ABIERTO (estado actual: ${current.estado}).`,
        );
      }

      const updated = await this.periodosRepository.update(
        cleanId,
        { estado: PERIODO_ESTADOS.CERRADO },
        tx,
      );

      await this.auditLogger.record(
        {
          usuarioId: actor?.id ?? null,
          accion: 'CLOSE',
          entidad: PERIODO_AUDIT_ENTITY,
          entidadId: updated.id,
          valorAnterior: toPeriodoAuditSnapshot(current),
          valorNuevo: toPeriodoAuditSnapshot(updated),
          motivo,
          fecha: new Date(),
        },
        tx,
      );

      return updated;
    });
  }

  /**
   * Closes an academic period for a specific IES (ADMIN or scoped OPERADOR_IES).
   */
  async closeForIes(
    periodoId: string,
    iesId: string,
    dto: ClosePeriodoDto = {},
    actor?: PeriodRequestActor,
  ): Promise<PeriodoIesConfigEntity> {
    const cleanPeriodoId = normalizeRequiredText(periodoId, 'periodoId');
    const cleanIesId = normalizeRequiredText(iesId, 'iesId');
    assertCloseIesAccess(cleanIesId, actor);

    const payload = dto
      ? ensureObjectPayload(dto, 'cerrar periodo por IES')
      : {};
    const motivo = normalizeOptionalText(payload.motivo, 'motivo') ?? null;

    return this.transactionRunner.run(async (tx) => {
      const iesExists = await this.iesExistenceChecker.exists(cleanIesId, tx);
      if (!iesExists) {
        throw new NotFoundException(
          `No existe una IES con id "${cleanIesId}".`,
        );
      }

      const periodo = await this.periodosRepository.findById(
        cleanPeriodoId,
        tx,
      );
      if (!periodo) {
        throw new NotFoundException(
          `No existe un periodo académico con id "${cleanPeriodoId}".`,
        );
      }
      if (periodo.estado !== PERIODO_ESTADOS.ABIERTO) {
        throw new ConflictException(
          `No se puede cerrar por IES un periodo que no está ABIERTO (estado actual: ${periodo.estado}).`,
        );
      }

      const existingConfig =
        await this.periodosIesConfigRepository.findByPeriodoAndIes(
          cleanPeriodoId,
          cleanIesId,
          tx,
        );
      if (existingConfig?.cerrado) {
        throw new ConflictException(
          `El periodo "${cleanPeriodoId}" ya se encuentra cerrado para la IES "${cleanIesId}".`,
        );
      }

      const saved = await this.periodosIesConfigRepository.upsert(
        {
          periodoId: cleanPeriodoId,
          iesId: cleanIesId,
          cerrado: true,
          fechaCierreIes: new Date(),
          motivoCierre: motivo,
        },
        tx,
      );

      await this.auditLogger.record(
        {
          usuarioId: actor?.id ?? null,
          accion: 'CLOSE',
          entidad: PERIODO_IES_CONFIG_AUDIT_ENTITY,
          entidadId: saved.id,
          valorAnterior: existingConfig
            ? toConfigAuditSnapshot(existingConfig)
            : null,
          valorNuevo: toConfigAuditSnapshot(saved),
          motivo,
          fecha: new Date(),
        },
        tx,
      );

      return saved;
    });
  }

  /**
   * Reopens a closed period with mandatory ADMIN role and mandatory motivo.
   */
  async reopen(
    id: string,
    dto: ReopenPeriodoDto,
    actor?: PeriodRequestActor,
  ): Promise<PeriodoEntity> {
    assertAdminAccess(actor);

    const cleanId = normalizeRequiredText(id, 'id');
    const payload = ensureObjectPayload(dto, 'reabrir periodo académico');
    const motivo = normalizeRequiredText(payload.motivo, 'motivo');

    return this.transactionRunner.run(async (tx) => {
      const current = await this.periodosRepository.findById(cleanId, tx);
      if (!current) {
        throw new NotFoundException(
          `No existe un periodo académico con id "${cleanId}".`,
        );
      }
      if (current.estado !== PERIODO_ESTADOS.CERRADO) {
        throw new ConflictException(
          `Solo se puede reabrir un periodo en estado CERRADO (estado actual: ${current.estado}).`,
        );
      }

      const updated = await this.periodosRepository.update(
        cleanId,
        { estado: PERIODO_ESTADOS.ABIERTO },
        tx,
      );

      await this.auditLogger.record(
        {
          usuarioId: actor?.id ?? null,
          accion: 'REOPEN',
          entidad: PERIODO_AUDIT_ENTITY,
          entidadId: updated.id,
          valorAnterior: toPeriodoAuditSnapshot(current),
          valorNuevo: toPeriodoAuditSnapshot(updated),
          motivo,
          fecha: new Date(),
        },
        tx,
      );

      return updated;
    });
  }

  /**
   * Exported cross-module guard helper (HU-BE-04.4): validates whether grades can
   * currently be written for a given (periodoId, iesId), factoring in `periodos_ies_config`.
   */
  async canWriteGrades(
    periodoId: string,
    iesId: string,
    referenceDate: Date = new Date(),
  ): Promise<boolean> {
    if (!periodoId?.trim() || !iesId?.trim()) {
      return false;
    }

    const periodo = await this.periodosRepository.findById(periodoId.trim());
    if (!periodo || periodo.estado !== PERIODO_ESTADOS.ABIERTO) {
      return false;
    }

    const config = await this.periodosIesConfigRepository.findByPeriodoAndIes(
      periodo.id,
      iesId.trim(),
    );

    if (config?.cerrado) {
      return false;
    }

    const effectiveDeadline = resolveEffectiveDeadline(periodo, config);
    return referenceDate.getTime() <= effectiveDeadline.getTime();
  }
}

function assertAdminAccess(actor?: PeriodRequestActor): void {
  if (!actor || actor.role === undefined || actor.role === null) {
    return;
  }
  if (actor.role !== PERIOD_ROLES.ADMIN) {
    throw new ForbiddenException(
      'Esta operación requiere el rol ADMIN de Secretaría.',
    );
  }
}

function assertCloseIesAccess(iesId: string, actor?: PeriodRequestActor): void {
  if (!actor || actor.role === undefined || actor.role === null) {
    return;
  }
  if (actor.role === PERIOD_ROLES.ADMIN) {
    return;
  }
  if (actor.role === PERIOD_ROLES.OPERADOR_IES) {
    if (!actor.iesId || actor.iesId.trim() !== iesId) {
      throw new ForbiddenException(
        'Un OPERADOR_IES solo puede cerrar el periodo de su propia IES.',
      );
    }
    return;
  }
  throw new ForbiddenException(
    'El rol autenticado no tiene permisos para cerrar el periodo de una IES.',
  );
}

function resolveEffectiveDeadline(
  periodo: PeriodoEntity,
  config: PeriodoIesConfigEntity | null,
): Date {
  if (
    config?.fechaLimiteExtendida &&
    config.fechaLimiteExtendida.getTime() > periodo.fechaCierre.getTime()
  ) {
    return config.fechaLimiteExtendida;
  }
  return periodo.fechaCierre;
}

function toPeriodoAuditSnapshot(
  entity: PeriodoEntity,
): Record<string, unknown> {
  return {
    id: entity.id,
    codigo: entity.codigo,
    fechaInicio: entity.fechaInicio.toISOString(),
    fechaFin: entity.fechaFin.toISOString(),
    fechaCierre: entity.fechaCierre.toISOString(),
    ventanasCargaCortes: entity.ventanasCargaCortes,
    ventanasAutorreportes: entity.ventanasAutorreportes,
    estado: entity.estado,
  };
}

function toConfigAuditSnapshot(
  config: PeriodoIesConfigEntity,
): Record<string, unknown> {
  return {
    id: config.id,
    periodoId: config.periodoId,
    iesId: config.iesId,
    fechaLimiteExtendida: config.fechaLimiteExtendida
      ? config.fechaLimiteExtendida.toISOString()
      : null,
    motivoAmpliacion: config.motivoAmpliacion,
    cerrado: config.cerrado,
    fechaCierreIes: config.fechaCierreIes
      ? config.fechaCierreIes.toISOString()
      : null,
    motivoCierre: config.motivoCierre,
  };
}
