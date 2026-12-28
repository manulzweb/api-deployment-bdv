import { Injectable } from '@nestjs/common';
import { BeneficiaryStatus } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { conflictOnDatabaseRule } from '../../../database/database-rule-conflict.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { TenantPrismaService } from '../../../database/tenant-prisma.service.js';
import { isUniqueViolation } from '../../../database/unique-conflict.js';
import { Prisma } from '../../../generated/prisma/client.js';
import {
  Prisma as TenantPrisma,
  type AcademicStatus as TenantAcademicStatus,
  type TrackingRecordStatus as TenantRecordStatus,
} from '../../../generated/prisma-tenant/client.js';
import type { TrackingRecord } from '../academic-tracking.types.js';
import {
  DuplicateTrackingRecordError,
  TrackingRecordDao,
  type BeneficiaryTarget,
  type ComputedTrackingUpdate,
  type IesSchemaTarget,
  type MetricsUpdate,
  type NewTrackingRecord,
  type StatusUpdate,
  type TrackingRecordBundle,
} from './tracking-record.dao.js';
import {
  toBeneficiaryStatus,
  toBundle,
  toTrackingRecord,
  type TenantClient,
} from './tracking-row.js';
import { assertTrackingViewsExist } from './tracking-views.js';

/**
 * Persists student tracking records in each IES schema (`TenantPrismaService`);
 * the views of `public` only tell which IES a record belongs to.
 */
@Injectable()
export class PrismaTrackingRecordDao extends TrackingRecordDao {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenants: TenantPrismaService,
  ) {
    super();
  }

  async findBeneficiaryTarget(
    beneficiaryId: string,
  ): Promise<BeneficiaryTarget | null> {
    const iesId = await this.tenants.findIesIdOfBeneficiary(beneficiaryId);
    if (!iesId) return null;

    const client = await this.tenants.forIes(iesId);
    const row = await client.beneficiary.findUnique({
      where: { id: beneficiaryId },
      select: {
        id: true,
        programId: true,
        currentSemester: true,
        status: true,
      },
    });
    if (!row) return null;

    return {
      id: row.id,
      iesId,
      programId: row.programId,
      currentSemester: row.currentSemester,
      status: toBeneficiaryStatus(row.status),
    };
  }

  async findById(id: string): Promise<TrackingRecordBundle | null> {
    const iesId = await this.findIesIdOfRecord(id);
    if (!iesId) return null;

    const client = await this.tenants.forIes(iesId);
    const row = await client.trackingRecord.findUnique({
      where: { id },
      include: { cutoffGrades: true, englishRecord: true },
    });
    return row ? toBundle(iesId, row) : null;
  }

  async findByIdInIesForUpdate(
    iesId: string,
    id: string,
    tx: Transaction,
  ): Promise<TrackingRecordBundle | null> {
    const client = tx as TenantClient;
    const schema = await this.tenants.schemaOf(iesId);
    // Schema name is validated by TenantPrismaService; raw SQL locks the row.
    await client.$queryRaw(
      TenantPrisma.sql`SELECT 1 FROM ${TenantPrisma.raw(`"${schema}"`)}."tracking_records" WHERE "id" = ${id} FOR UPDATE`,
    );
    const row = await client.trackingRecord.findUnique({
      where: { id },
      include: { cutoffGrades: true, englishRecord: true },
    });
    return row ? toBundle(iesId, row) : null;
  }

  async findByBeneficiaryAndPeriod(
    iesId: string,
    beneficiaryId: string,
    periodId: string,
    tx?: Transaction,
  ): Promise<TrackingRecordBundle | null> {
    return this.onTenant(iesId, tx, async (client) => {
      const row = await client.trackingRecord.findUnique({
        where: { beneficiaryId_periodId: { beneficiaryId, periodId } },
        include: { cutoffGrades: true, englishRecord: true },
      });
      return row ? toBundle(iesId, row) : null;
    });
  }

  async create(
    data: NewTrackingRecord,
    tx?: Transaction,
  ): Promise<TrackingRecordBundle> {
    return this.onTenant(data.iesId, tx, async (client) => {
      try {
        const created = await conflictOnDatabaseRule(
          client.trackingRecord.create({
            data: {
              beneficiaryId: data.beneficiaryId,
              periodId: data.periodId,
              programId: data.programId,
              semester: data.semester,
              versionId: data.versionId,
            },
            include: { cutoffGrades: true, englishRecord: true },
          }),
        );
        return toBundle(data.iesId, created);
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new DuplicateTrackingRecordError(
            data.beneficiaryId,
            data.periodId,
          );
        }
        throw error;
      }
    });
  }

  async updateSemester(
    iesId: string,
    id: string,
    semester: number,
    tx?: Transaction,
  ): Promise<TrackingRecordBundle> {
    return this.onTenant(iesId, tx, async (client) => {
      const row = await conflictOnDatabaseRule(
        client.trackingRecord.update({
          where: { id },
          data: { semester },
          include: { cutoffGrades: true, englishRecord: true },
        }),
      );
      return toBundle(iesId, row);
    });
  }

  async createManyForPeriod(
    iesId: string,
    records: NewTrackingRecord[],
    tx?: Transaction,
  ): Promise<TrackingRecord[]> {
    if (records.length === 0) return [];
    return this.onTenant(iesId, tx, async (client) => {
      const rows = await conflictOnDatabaseRule(
        client.trackingRecord.createManyAndReturn({
          data: records.map((item) => ({
            beneficiaryId: item.beneficiaryId,
            periodId: item.periodId,
            programId: item.programId,
            semester: item.semester,
            versionId: item.versionId,
          })),
          skipDuplicates: true,
        }),
      );
      return rows.map((row) => toTrackingRecord(iesId, row));
    });
  }

  async findActiveBeneficiariesByIes(
    iesId: string,
  ): Promise<BeneficiaryTarget[]> {
    const client = await this.tenants.forIes(iesId);
    const rows = await client.beneficiary.findMany({
      where: { status: BeneficiaryStatus.ACTIVE },
      select: {
        id: true,
        programId: true,
        currentSemester: true,
        status: true,
      },
    });
    return rows.map((row) => ({
      id: row.id,
      iesId,
      programId: row.programId,
      currentSemester: row.currentSemester,
      status: toBeneficiaryStatus(row.status),
    }));
  }

  async findAllIesWithSchemas(): Promise<IesSchemaTarget[]> {
    const rows = await this.prisma.ies.findMany({
      where: { schemaName: { not: null } },
      select: { id: true, schemaName: true },
    });
    return rows.filter(
      (row): row is IesSchemaTarget => row.schemaName !== null,
    );
  }

  async updateComputedFields(
    iesId: string,
    id: string,
    data: ComputedTrackingUpdate,
    tx: Transaction,
  ): Promise<TrackingRecord> {
    const updated = await conflictOnDatabaseRule(
      (tx as TenantClient).trackingRecord.update({
        where: { id },
        data: {
          estimatedGrade: data.estimatedGrade,
          finalGrade: data.finalGrade,
          normalizedGrade: data.normalizedGrade,
          academicStatus: data.academicStatus as TenantAcademicStatus | null,
          ...(data.observations !== undefined && {
            observations: data.observations,
          }),
        },
      }),
    );
    return toTrackingRecord(iesId, updated);
  }

  async updateMetrics(
    iesId: string,
    id: string,
    data: MetricsUpdate,
    tx: Transaction,
  ): Promise<TrackingRecordBundle> {
    const client = tx as TenantClient;
    await conflictOnDatabaseRule(
      client.trackingRecord.update({
        where: { id },
        data: {
          ...(data.attendancePct !== undefined && {
            attendancePct: data.attendancePct,
          }),
          ...(data.failedSubjects !== undefined && {
            failedSubjects: data.failedSubjects,
          }),
          ...(data.merits !== undefined && { merits: data.merits }),
          ...(data.observations !== undefined && {
            observations: data.observations,
          }),
          ...(data.recommendations !== undefined && {
            recommendations: data.recommendations,
          }),
          academicStatus: data.academicStatus as TenantAcademicStatus | null,
        },
      }),
    );

    if (data.englishRecord !== undefined) {
      await conflictOnDatabaseRule(
        client.englishRecord.upsert({
          where: { trackingRecordId: id },
          create: {
            trackingRecordId: id,
            applies: data.englishRecord.applies,
            grade: data.englishRecord.grade,
            passed: data.englishRecord.passed,
            languageLevel: data.englishRecord.languageLevel,
          },
          update: {
            applies: data.englishRecord.applies,
            grade: data.englishRecord.grade,
            passed: data.englishRecord.passed,
            languageLevel: data.englishRecord.languageLevel,
          },
        }),
      );
    }

    const refreshed = await client.trackingRecord.findUniqueOrThrow({
      where: { id },
      include: { cutoffGrades: true, englishRecord: true },
    });
    return toBundle(iesId, refreshed);
  }

  async updateStatus(
    iesId: string,
    id: string,
    data: StatusUpdate,
    tx: Transaction,
  ): Promise<TrackingRecord> {
    const updated = await conflictOnDatabaseRule(
      (tx as TenantClient).trackingRecord.update({
        where: { id },
        data: {
          status: data.status as TenantRecordStatus,
          ...(data.returnComment !== undefined && {
            returnComment: data.returnComment,
          }),
          ...(data.closedAt !== undefined && { closedAt: data.closedAt }),
        },
      }),
    );
    return toTrackingRecord(iesId, updated);
  }

  private async findIesIdOfRecord(id: string): Promise<string | null> {
    await assertTrackingViewsExist(this.prisma);
    const rows = await this.prisma.$queryRaw<{ ies_id: string }[]>(Prisma.sql`
      SELECT ies_id FROM public.v_tracking_records WHERE id = ${id} LIMIT 1`);
    return rows[0]?.ies_id ?? null;
  }

  private async onTenant<T>(
    iesId: string,
    tx: Transaction,
    work: (client: TenantClient) => Promise<T>,
  ): Promise<T> {
    if (tx) return work(tx as TenantClient);
    const client = await this.tenants.forIes(iesId);
    return client.$transaction((tenantTx) => work(tenantTx));
  }
}
