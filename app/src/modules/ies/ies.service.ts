import { IesStatus } from '../../common/enums/index.js';
import type { Page } from '../../common/dto/page.js';
import { toPage } from '../../common/utils/to-page.js';
import {
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { AuthUser } from '../../common/decorators/index.js';
import { ScopeService } from '../auth/index.js';
import { AuditLogger } from '../../common/ports/audit-logger.js';
import { IesFolders } from '../../common/ports/file-storage.js';
import { GradingModelAvailability } from '../../common/ports/grading-model-availability.js';
import {
  iesStorageFolder,
  InvalidStorageFolderError,
} from '../../common/utils/ies-storage-folder.js';
import {
  TransactionRunner,
  type Transaction,
} from '../../common/ports/transaction-runner.js';
import type { CreateIesDto } from './dto/create-ies.dto.js';
import type { IesQueryDto } from './dto/ies-query.dto.js';
import type { UpdateIesDto } from './dto/update-ies.dto.js';
import { PendingGradingModelAvailability } from './pending-grading-model-availability.js';
import type { GradingModelPublishedEvent, Ies } from './ies.types.js';
import { IesDao, type IesFilter } from './dao/ies.dao.js';

const AUDIT_ENTITY = 'ies';

@Injectable()
export class IesService {
  constructor(
    private readonly iesDao: IesDao,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
    // GradingModelsModule (global) provides it; a test may load only this module.
    @Optional()
    private readonly gradingModels: GradingModelAvailability = new PendingGradingModelAvailability(),
    private readonly scope: ScopeService,
    private readonly folders: IesFolders,
  ) {}

  /**
   * Registers an IES, which starts as DRAFT, and creates its storage folder,
   * named after its NIT. The folder is created last, inside the transaction:
   * if it fails, the IES is not registered.
   */
  create(dto: CreateIesDto, user: AuthUser): Promise<Ies> {
    return this.transactions.run(async (tx) => {
      await this.assertNitIsAvailable(dto.taxId, tx);

      const created = await this.iesDao.create(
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
          action: 'CREATE',
          entity: AUDIT_ENTITY,
          entityId: created.id,
          iesId: created.id,
          newValue: created,
        },
        tx,
      );
      await this.createFolder(created.taxId);
      return created;
    });
  }

  /** Lists every IES for global users and only their own for operators. */
  async findAll(
    { page, limit, ...filter }: IesQueryDto,
    user: AuthUser,
  ): Promise<Page<Ies>> {
    const scoped = scopeFilter(filter, user);
    if (!scoped) return toPage([], 0, { page, limit });

    const { data, total } = await this.iesDao.findAll(scoped, { page, limit });
    return toPage(data, total, { page, limit });
  }

  /** Answers 404 outside the user's scope, so the record is not revealed. */
  async findOne(id: string, user: AuthUser): Promise<Ies> {
    await this.scope.assertIesAccess(user, id);
    return this.getById(id);
  }

  /**
   * The name of the user's own IES. A student may not read the record itself,
   * which holds the NIT and contact data.
   */
  async findOwn(user: AuthUser): Promise<{ id: string; name: string }> {
    const iesId = user.scope.type === 'GLOBAL' ? null : user.scope.iesId;
    if (!iesId) throw new NotFoundException('IES not found.');
    const { id, name } = await this.getById(iesId);
    return { id, name };
  }

  /** Internal lookup for scoped storage operations. */
  findById(id: string) {
    return this.iesDao.findById(id);
  }

  async exists(id: string, tx?: Transaction): Promise<boolean> {
    return (await this.iesDao.findById(id, tx)) !== null;
  }

  update(id: string, dto: UpdateIesDto, user: AuthUser): Promise<Ies> {
    const { reason, ...changes } = dto;

    return this.transactions.run(async (tx) => {
      const current = await this.getById(id, tx);
      const nitChanges = isNitChange(current.taxId, changes.taxId);
      if (changes.taxId) await this.assertNitIsAvailable(changes.taxId, tx, id);
      if (nitChanges) await this.assertNitIsUnlocked(current);
      if (
        changes.status === IesStatus.ACTIVE &&
        current.status !== IesStatus.ACTIVE
      ) {
        await this.assertHasPublishedModel(id, tx);
      }

      const updated = await this.applyChanges(current, changes, tx, {
        userId: user.id,
        reason: reason,
      });
      if (nitChanges) await this.createFolder(updated.taxId);
      return updated;
    });
  }

  /** Activates a DRAFT IES when its first model is published. Idempotent. */
  handleGradingModelPublished(event: GradingModelPublishedEvent): Promise<Ies> {
    return this.transactions.run(async (tx) => {
      const current = await this.getById(event.iesId, tx);
      if (current.status !== IesStatus.DRAFT) return current;

      return this.applyChanges(current, { status: IesStatus.ACTIVE }, tx, {
        userId: event.userId ?? null,
        reason: `Activated automatically when grading model ${event.gradingModelId} (v${event.version}) was published.`,
      });
    });
  }

  private async applyChanges(
    current: Ies,
    changes: Omit<UpdateIesDto, 'reason'>,
    tx: Transaction,
    author: { userId: string | null; reason?: string | null },
  ): Promise<Ies> {
    const updated = await this.iesDao.update(current.id, changes, tx);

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
    const ies = await this.iesDao.findById(id, tx);
    if (!ies) throw new NotFoundException(`IES "${id}" does not exist.`);
    return ies;
  }

  private async assertNitIsAvailable(
    taxId: string,
    tx: Transaction,
    ownId?: string,
  ): Promise<void> {
    const existing = await this.iesDao.findByNit(taxId, tx);
    if (existing && existing.id !== ownId) {
      throw new ConflictException(
        `An IES with tax id "${taxId}" is already registered.`,
      );
    }
  }

  /**
   * The files of an IES live in a folder named after its NIT, so the NIT is
   * locked once the folder holds a file.
   */
  private async assertNitIsUnlocked(current: Ies): Promise<void> {
    const folder = storageFolderOrNull(current.taxId);
    // A NIT stored before the current rule never got a folder: it may change.
    if (folder === null) return;
    if (await this.folders.hasFiles(folder)) {
      throw new ConflictException(
        'The tax id of an IES cannot change once the IES stores files.',
      );
    }
  }

  /**
   * Creates the folder of a NIT. A folder that already holds files belongs to
   * whoever used that NIT before, so the NIT is refused rather than shared.
   */
  private async createFolder(taxId: string): Promise<void> {
    const folder = storageFolderOrNull(taxId);
    if (folder === null) {
      throw new ConflictException(
        `Tax id "${taxId}" cannot name the storage folder of the IES.`,
      );
    }
    if (await this.folders.hasFiles(folder)) {
      throw new ConflictException(
        `The storage folder of tax id "${taxId}" already holds files of another IES.`,
      );
    }
    await this.folders.create(folder);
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

/** The folder of a NIT, or null for a NIT stored before the current rule. */
function storageFolderOrNull(taxId: string): string | null {
  try {
    return iesStorageFolder(taxId);
  } catch (error) {
    if (error instanceof InvalidStorageFolderError) return null;
    throw error;
  }
}

/** Whether an update changes the NIT; case does not count, as in the index. */
function isNitChange(current: string, next: string | undefined): boolean {
  return next !== undefined && next.toUpperCase() !== current.toUpperCase();
}

/** Global users see every IES, an operator only theirs and a student none. */
function scopeFilter(filter: IesFilter, user: AuthUser): IesFilter | null {
  switch (user.scope.type) {
    case 'GLOBAL':
      return filter;
    case 'IES':
      return { ...filter, id: user.scope.iesId };
    case 'STUDENT':
      return null;
  }
}
