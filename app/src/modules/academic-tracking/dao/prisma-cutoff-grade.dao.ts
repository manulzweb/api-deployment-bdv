import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { CutoffGradeStatus } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { conflictOnDatabaseRule } from '../../../database/database-rule-conflict.js';
import { PrismaService } from '../../../database/prisma.service.js';
import type { CutoffGradeStatus as TenantCutoffStatus } from '../../../generated/prisma-tenant/client.js';
import {
  CUTOFF_GRADE_AUDIT_ENTITY,
  type CutoffGrade,
  type CutoffGradeHistoryEntry,
  type CutoffGradeHistorySnapshot,
} from '../academic-tracking.types.js';
import { calendarDateToUtcDate } from './calendar-date.js';
import {
  CutoffGradeDao,
  type CorrectCutoffGradeParams,
  type UpsertCutoffGradeParams,
} from './cutoff-grade.dao.js';
import { toCutoffGrade, type TenantClient } from './tracking-row.js';

const cutoffHistorySnapshotSchema = z.object({
  grade: z.number().nullable().default(null),
  cumulativeGrade: z.number().nullable().default(null),
  progressPct: z.number().nullable().default(null),
  gradedOn: z.string().nullable().default(null),
  notGraded: z.boolean().default(false),
  notGradedReason: z.string().nullable().default(null),
  notes: z.string().nullable().default(null),
  status: z.enum(CutoffGradeStatus),
  correctionReason: z.string().nullable().default(null),
});

/** Persists cutoff grades in the IES schema; their history comes from the audit log. */
@Injectable()
export class PrismaCutoffGradeDao extends CutoffGradeDao {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async upsertCutoffGrade(
    params: UpsertCutoffGradeParams,
    tx: Transaction,
  ): Promise<CutoffGrade> {
    const gradedOn = params.gradedOn
      ? calendarDateToUtcDate(params.gradedOn)
      : null;
    const row = await conflictOnDatabaseRule(
      (tx as TenantClient).cutoffGrade.upsert({
        where: {
          trackingRecordId_componentId: {
            trackingRecordId: params.trackingRecordId,
            componentId: params.componentId,
          },
        },
        create: {
          trackingRecordId: params.trackingRecordId,
          componentId: params.componentId,
          grade: params.grade,
          cumulativeGrade: params.cumulativeGrade,
          progressPct: params.progressPct,
          gradedOn,
          notGraded: params.notGraded,
          notGradedReason: params.notGradedReason,
          notes: params.notes,
          status: params.status as TenantCutoffStatus,
          registeredById: params.registeredById,
          submittedAt: params.submittedAt,
        },
        update: {
          grade: params.grade,
          cumulativeGrade: params.cumulativeGrade,
          progressPct: params.progressPct,
          gradedOn,
          notGraded: params.notGraded,
          notGradedReason: params.notGradedReason,
          notes: params.notes,
          status: params.status as TenantCutoffStatus,
          registeredById: params.registeredById,
          submittedAt: params.submittedAt,
        },
      }),
    );
    return toCutoffGrade(row);
  }

  async correctCutoffGrade(
    params: CorrectCutoffGradeParams,
    tx: Transaction,
  ): Promise<CutoffGrade> {
    const client = tx as TenantClient;
    // PostgreSQL trigger requires reopening SUBMITTED -> DRAFT with a new
    // correction_reason before updating values and re-submitting.
    await conflictOnDatabaseRule(
      client.cutoffGrade.update({
        where: { id: params.cutoffGradeId },
        data: {
          status: CutoffGradeStatus.DRAFT as TenantCutoffStatus,
          correctionReason: params.correctionReason,
        },
      }),
    );
    const updated = await conflictOnDatabaseRule(
      client.cutoffGrade.update({
        where: { id: params.cutoffGradeId },
        data: {
          grade: params.grade,
          cumulativeGrade: params.cumulativeGrade,
          progressPct: params.progressPct,
          gradedOn: params.gradedOn
            ? calendarDateToUtcDate(params.gradedOn)
            : null,
          notGraded: params.notGraded,
          notGradedReason: params.notGradedReason,
          notes: params.notes,
          status: CutoffGradeStatus.SUBMITTED as TenantCutoffStatus,
          registeredById: params.registeredById,
          submittedAt: params.submittedAt,
        },
      }),
    );
    return toCutoffGrade(updated);
  }

  async findCutoffHistory(
    cutoffId: string,
  ): Promise<CutoffGradeHistoryEntry[]> {
    const rows = await this.prisma.auditLog.findMany({
      where: { entity: CUTOFF_GRADE_AUDIT_ENTITY, entityId: cutoffId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    if (rows.length === 0) return [];

    const userIds = [...new Set(rows.map((row) => row.userId))];
    const users = await this.prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, name: true },
    });
    const namesById = new Map(users.map((user) => [user.id, user.name]));

    return rows.map((row) => ({
      id: row.id,
      action: row.action,
      changedById: row.userId,
      changedByName: namesById.get(row.userId) ?? null,
      changedAt: row.createdAt,
      reason: row.reason,
      previousValue: parseCutoffSnapshot(row.oldValue),
      newValue: parseCutoffSnapshot(row.newValue),
    }));
  }
}

function parseCutoffSnapshot(
  value: unknown,
): CutoffGradeHistorySnapshot | null {
  if (value === null || value === undefined) return null;
  const parsed = cutoffHistorySnapshotSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
