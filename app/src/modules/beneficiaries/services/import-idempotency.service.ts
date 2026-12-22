import { createHash } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import { describeError } from '../../../common/utils/error-details.js';
import {
  ImportOperationDao,
  type ImportOperation,
  type ImportProgress,
} from '../dao/import-operation.dao.js';

/** An operation without news for this long was abandoned by its process. */
const ABANDONED_MS = 5 * 60 * 1_000;

export interface ImportCheckpoint {
  /** Rows already imported by an earlier attempt of the same operation. */
  done: ImportProgress;
  /** Also keeps the operation alive. */
  record(row: number, beneficiaryId: string | null): Promise<void>;
}

/** Runs an import once per `Idempotency-Key`; PostgreSQL holds the guarantee. */
@Injectable()
export class ImportIdempotencyService {
  private readonly logger = new Logger(ImportIdempotencyService.name);

  constructor(private readonly operations: ImportOperationDao) {}

  async run<T extends object>(
    request: { key: string; user: AuthUser; content: Uint8Array },
    execute: (checkpoint: ImportCheckpoint) => Promise<T>,
  ): Promise<T> {
    const { key, user, content } = request;
    const requestHash = createHash('sha256').update(content).digest('hex');
    const scope = user.scope.type === 'IES' ? user.scope.iesId : 'global';
    const { created, operation } = await this.operations.reserve(
      { scope, userId: user.id, key },
      requestHash,
    );
    if (operation.requestHash !== requestHash) {
      throw new UnprocessableEntityException(
        'This Idempotency-Key was used with a different file.',
      );
    }
    if (operation.status === 'COMPLETED') return operation.response as T;
    if (!created) await this.claim(operation);

    const progress = { ...operation.progress };
    try {
      const response = await execute({
        done: operation.progress,
        record: async (row, beneficiaryId) => {
          if (beneficiaryId) progress[String(row)] = beneficiaryId;
          await this.operations.saveProgress(operation.id, progress);
        },
      });
      await this.operations.complete(operation.id, response);
      return response;
    } catch (error) {
      // A retry with the same key resumes from the recorded rows.
      await this.operations.fail(operation.id).catch((failure: unknown) => {
        this.logger.error(
          `Could not mark the import: ${describeError(failure)}`,
        );
      });
      throw error;
    }
  }

  private async claim(operation: ImportOperation): Promise<void> {
    const running =
      operation.status === 'PROCESSING' &&
      Date.now() - operation.updatedAt.getTime() < ABANDONED_MS;
    if (running || !(await this.operations.takeOver(operation))) {
      throw new ConflictException('This import is still being processed.');
    }
  }
}
