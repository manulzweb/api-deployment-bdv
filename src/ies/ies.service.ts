import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AlcanceService, type Usuario } from '../auth/index.js';
import { AuditLogger } from '../common/audit/audit-logger.js';
import {
  TransactionRunner,
  type Transaction,
} from '../common/persistence/transaction-runner.js';
import type { CreateIesDto } from './dto/create-ies.dto.js';
import type { IesQueryDto } from './dto/ies-query.dto.js';
import type { UpdateIesDto } from './dto/update-ies.dto.js';
import { GradingModelAvailability } from './grading-model-availability.js';
import type { GradingModelPublishedEvent, Ies } from './ies.types.js';
import { IesRepository } from './repositories/ies.repository.js';

const AUDIT_ENTITY = 'ies';

@Injectable()
export class IesService {
  constructor(
    private readonly repository: IesRepository,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
    private readonly gradingModels: GradingModelAvailability,
    private readonly scope: AlcanceService,
  ) {}

  /** Registers an IES, which starts as BORRADOR. */
  create(dto: CreateIesDto, user: Usuario): Promise<Ies> {
    return this.transactions.run(async (tx) => {
      await this.assertNitIsAvailable(dto.nit, tx);

      const created = await this.repository.create(
        {
          ...dto,
          datosContacto: dto.datosContacto ?? null,
          estado: 'BORRADOR',
        },
        tx,
      );
      await this.audit.record(
        {
          userId: user.id,
          action: 'CREATE',
          entity: AUDIT_ENTITY,
          entityId: created.id,
          iesId: created.id,
          newValue: created,
        },
        tx,
      );
      return created;
    });
  }

  /** Lists every IES for global users and only their own for operators. */
  async findAll(query: IesQueryDto, user: Usuario): Promise<Ies[]> {
    switch (user.alcance.tipo) {
      case 'GLOBAL':
        return this.repository.findAll(query);
      case 'IES':
        return this.repository.findAll({ ...query, id: user.alcance.iesId });
      case 'ESTUDIANTE':
        return [];
    }
  }

  /** Answers 404 outside the user's scope, so the record is not revealed. */
  async findOne(id: string, user: Usuario): Promise<Ies> {
    await this.scope.asegurarIes(user, id);
    return this.getById(id);
  }

  async exists(id: string, tx?: Transaction): Promise<boolean> {
    return (await this.repository.findById(id, tx)) !== null;
  }

  update(id: string, dto: UpdateIesDto, user: Usuario): Promise<Ies> {
    const { motivo, ...changes } = dto;

    return this.transactions.run(async (tx) => {
      const current = await this.getById(id, tx);
      if (changes.nit) await this.assertNitIsAvailable(changes.nit, tx, id);
      if (changes.estado === 'ACTIVA' && current.estado !== 'ACTIVA') {
        await this.assertHasPublishedModel(id, tx);
      }

      return this.applyChanges(current, changes, tx, {
        userId: user.id,
        reason: motivo,
      });
    });
  }

  /** Activates a BORRADOR IES when its first model is published. Idempotent. */
  handleGradingModelPublished(event: GradingModelPublishedEvent): Promise<Ies> {
    return this.transactions.run(async (tx) => {
      const current = await this.getById(event.iesId, tx);
      if (current.estado !== 'BORRADOR') return current;

      return this.applyChanges(current, { estado: 'ACTIVA' }, tx, {
        userId: event.usuarioId ?? null,
        reason: `Activación automática por publicación del modelo ${event.modeloId} (v${event.version}).`,
      });
    });
  }

  private async applyChanges(
    current: Ies,
    changes: Omit<UpdateIesDto, 'motivo'>,
    tx: Transaction,
    author: { userId: string | null; reason?: string | null },
  ): Promise<Ies> {
    const updated = await this.repository.update(current.id, changes, tx);

    await this.audit.record(
      {
        ...author,
        action: current.estado === updated.estado ? 'UPDATE' : 'STATUS_CHANGE',
        entity: AUDIT_ENTITY,
        entityId: updated.id,
        iesId: updated.id,
        oldValue: current,
        newValue: updated,
      },
      tx,
    );
    return updated;
  }

  private async getById(id: string, tx?: Transaction): Promise<Ies> {
    const ies = await this.repository.findById(id, tx);
    if (!ies) throw new NotFoundException(`No existe una IES con id "${id}".`);
    return ies;
  }

  private async assertNitIsAvailable(
    nit: string,
    tx: Transaction,
    ownId?: string,
  ): Promise<void> {
    const existing = await this.repository.findByNit(nit, tx);
    if (existing && existing.id !== ownId) {
      throw new ConflictException(
        `Ya existe una IES registrada con el NIT "${nit}".`,
      );
    }
  }

  private async assertHasPublishedModel(
    id: string,
    tx: Transaction,
  ): Promise<void> {
    if (!(await this.gradingModels.hasPublishedModel(id, tx))) {
      throw new ConflictException(
        'Una IES no puede pasar a ACTIVA sin un modelo de calificación PUBLICADO.',
      );
    }
  }
}
