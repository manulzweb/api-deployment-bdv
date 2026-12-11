import { IesStatus } from '../../common/enums/index.js';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../common/decorators/index.js';
import { ScopeService } from '../auth/index.js';
import {
  AuditLogWriter,
  SYSTEM_AUTHOR,
} from '../../common/ports/audit-log-writer.js';
import {
  TransactionRunner,
  type Transaction,
} from '../../common/ports/transaction-runner.js';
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
    private readonly audit: AuditLogWriter,
    private readonly gradingModels: GradingModelAvailability,
    private readonly scope: ScopeService,
  ) {}

  /** Registers an IES, which starts as DRAFT. */
  create(dto: CreateIesDto, user: AuthUser): Promise<Ies> {
    return this.transactions.run(async (tx) => {
      await this.assertNitIsAvailable(dto.taxId, tx);

      const created = await this.repository.create(
        {
          ...dto,
          contactInfo: dto.contactInfo ?? null,
          status: IesStatus.DRAFT,
        },
        tx,
      );
      await this.audit.record(
        {
          userId: user.id,
          userRole: user.role,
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
  async findAll(query: IesQueryDto, user: AuthUser): Promise<Ies[]> {
    switch (user.scope.type) {
      case 'GLOBAL':
        return this.repository.findAll(query);
      case 'IES':
        return this.repository.findAll({ ...query, id: user.scope.iesId });
      case 'STUDENT':
        return [];
    }
  }

  /** Answers 404 outside the user's scope, so the record is not revealed. */
  async findOne(id: string, user: AuthUser): Promise<Ies> {
    await this.scope.assertIesAccess(user, id);
    return this.getById(id);
  }

  async exists(id: string, tx?: Transaction): Promise<boolean> {
    return (await this.repository.findById(id, tx)) !== null;
  }

  update(id: string, dto: UpdateIesDto, user: AuthUser): Promise<Ies> {
    const { reason, ...changes } = dto;

    return this.transactions.run(async (tx) => {
      const current = await this.getById(id, tx);
      if (changes.taxId) await this.assertNitIsAvailable(changes.taxId, tx, id);
      if (
        changes.status === IesStatus.ACTIVE &&
        current.status !== IesStatus.ACTIVE
      ) {
        await this.assertHasPublishedModel(id, tx);
      }

      return this.applyChanges(current, changes, tx, {
        userId: user.id,
        userRole: user.role,
        reason: reason,
      });
    });
  }

  /** Activates a DRAFT IES when its first model is published. Idempotent. */
  handleGradingModelPublished(event: GradingModelPublishedEvent): Promise<Ies> {
    return this.transactions.run(async (tx) => {
      const current = await this.getById(event.iesId, tx);
      if (current.status !== IesStatus.DRAFT) return current;

      return this.applyChanges(current, { status: IesStatus.ACTIVE }, tx, {
        // Automatic change: the system acts on behalf of whoever published.
        userId: event.userId ?? SYSTEM_AUTHOR.userId,
        userRole: SYSTEM_AUTHOR.userRole,
        reason: `Activated automatically when grading model ${event.gradingModelId} (v${event.version}) was published.`,
      });
    });
  }

  private async applyChanges(
    current: Ies,
    changes: Omit<UpdateIesDto, 'reason'>,
    tx: Transaction,
    author: { userId: string; userRole: string; reason?: string | null },
  ): Promise<Ies> {
    const updated = await this.repository.update(current.id, changes, tx);

    await this.audit.record(
      {
        ...author,
        action: current.status === updated.status ? 'UPDATE' : 'STATUS_CHANGE',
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
    if (!ies) throw new NotFoundException(`IES "${id}" does not exist.`);
    return ies;
  }

  private async assertNitIsAvailable(
    taxId: string,
    tx: Transaction,
    ownId?: string,
  ): Promise<void> {
    const existing = await this.repository.findByNit(taxId, tx);
    if (existing && existing.id !== ownId) {
      throw new ConflictException(
        `An IES with tax id "${taxId}" is already registered.`,
      );
    }
  }

  private async assertHasPublishedModel(
    id: string,
    tx: Transaction,
  ): Promise<void> {
    if (!(await this.gradingModels.hasPublishedModel(id, tx))) {
      throw new ConflictException(
        'An IES cannot become ACTIVE without a PUBLISHED grading model.',
      );
    }
  }
}
