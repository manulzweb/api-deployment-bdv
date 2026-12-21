import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import {
  ImportOperationDao,
  type ImportOperation,
  type ImportOperationKey,
  type ImportProgress,
} from './import-operation.dao.js';

const OPERATION = 'beneficiary-import';
const RETENTION_MS = 24 * 60 * 60 * 1_000;

@Injectable()
export class PrismaImportOperationDao extends ImportOperationDao {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async reserve(
    { scope, userId, key }: ImportOperationKey,
    requestHash: string,
  ): Promise<{ created: boolean; operation: ImportOperation }> {
    await this.prisma.idempotencyKey.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
    const unique = { scope, userId, operation: OPERATION, key };
    // The unique index makes the reservation visible to concurrent requests.
    const { count } = await this.prisma.idempotencyKey.createMany({
      data: [
        {
          ...unique,
          requestHash,
          expiresAt: new Date(Date.now() + RETENTION_MS),
        },
      ],
      skipDuplicates: true,
    });
    const row = await this.prisma.idempotencyKey.findUniqueOrThrow({
      where: { scope_userId_operation_key: unique },
    });
    return {
      created: count === 1,
      operation: {
        id: row.id,
        requestHash: row.requestHash,
        status: row.status as ImportOperation['status'],
        response: row.response,
        progress: row.progress as ImportProgress,
        updatedAt: row.updatedAt,
      },
    };
  }

  async takeOver({ id, updatedAt }: ImportOperation): Promise<boolean> {
    const { count } = await this.prisma.idempotencyKey.updateMany({
      where: { id, updatedAt },
      data: { status: 'PROCESSING', updatedAt: new Date() },
    });
    return count === 1;
  }

  async saveProgress(id: string, progress: ImportProgress): Promise<void> {
    await this.prisma.idempotencyKey.update({
      where: { id },
      data: { progress, updatedAt: new Date() },
    });
  }

  async complete(id: string, response: object): Promise<void> {
    await this.prisma.idempotencyKey.update({
      where: { id },
      data: {
        status: 'COMPLETED',
        responseCode: 200,
        response: response as Prisma.InputJsonValue,
        updatedAt: new Date(),
      },
    });
  }

  async fail(id: string): Promise<void> {
    await this.prisma.idempotencyKey.update({
      where: { id },
      data: { status: 'FAILED', updatedAt: new Date() },
    });
  }
}
