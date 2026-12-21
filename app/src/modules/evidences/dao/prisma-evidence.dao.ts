// cspell:words xact hashtext
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type {
  CondonationPlanStatus,
  EvidenceFileFormat,
  EvidenceStatus,
} from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { TenantPrismaService } from '../../../database/tenant-prisma.service.js';
import {
  Prisma as TenantPrisma,
  type Evidence as EvidenceRow,
} from '../../../generated/prisma-tenant/client.js';
import type { Evidence } from '../evidences.types.js';
import { assertPlanAcceptsEvidence } from '../rules/plan-evidence.js';
import {
  EvidenceDao,
  type EvidenceFilter,
  type NewEvidence,
} from './evidence.dao.js';

type TenantClient = TenantPrisma.TransactionClient;

/** Evidences in the tenant table `evidences` of each IES. */
@Injectable()
export class PrismaEvidenceDao extends EvidenceDao {
  constructor(private readonly tenants: TenantPrismaService) {
    super();
  }

  async review(
    iesId: string,
    id: string,
    beneficiaryId: string,
    status: 'ACCEPTED' | 'REJECTED',
    comment: string | null,
    userId: string,
    tx: Transaction,
  ): Promise<Evidence | null> {
    const client = tx as TenantClient;
    const result = await client.evidence.updateMany({
      where: { id, beneficiaryId, status: 'PENDING' },
      data: {
        status,
        reviewComment: comment,
        reviewedById: userId,
        reviewedAt: new Date(),
      },
    });
    if (!result.count) return null;
    const row = await client.evidence.findUniqueOrThrow({ where: { id } });
    return toEvidence(iesId, row);
  }

  async create(data: NewEvidence, tx: Transaction): Promise<Evidence> {
    const { iesId, ...fields } = data;
    const client = tx as TenantClient;
    // Serializes closure and replacements: two uploads over the same previous
    // evidence must not get the same version number.
    if (fields.planId || fields.previousEvidenceId) {
      await client.$executeRaw`SELECT pg_advisory_xact_lock(15::int, hashtext(${fields.beneficiaryId}))`;
    }
    if (fields.planId) {
      const beneficiary = await client.beneficiary.findUnique({
        where: { id: fields.beneficiaryId },
        select: { status: true },
      });
      if (beneficiary?.status === 'CONDONED')
        throw new ConflictException(
          'The beneficiary has completed condonation.',
        );
      // FOR SHARE holds the status until the commit: a status change of the
      // plan (a compare-and-set UPDATE) waits for the upload, or the upload
      // reads the status it left.
      const schema = TenantPrisma.raw(
        '"' + (await this.tenants.schemaOf(iesId)) + '"',
      );
      const [plan] = await client.$queryRaw<
        { status: CondonationPlanStatus }[]
      >`
        SELECT status FROM ${schema}.condonation_plans
        WHERE id = ${fields.planId}
          AND beneficiary_id = ${fields.beneficiaryId}
          AND period_id = ${fields.periodId}
        FOR SHARE`;
      if (!plan)
        throw new NotFoundException(
          'Plan not found for this beneficiary and period.',
        );
      assertPlanAcceptsEvidence(plan.status);
    }
    const owned = {
      beneficiaryId: fields.beneficiaryId,
      periodId: fields.periodId,
    };
    if (
      fields.interviewId &&
      !(await client.interview.findFirst({
        where: { id: fields.interviewId, ...owned },
        select: { id: true },
      }))
    )
      throw new NotFoundException(
        'Interview not found for this beneficiary and period.',
      );
    if (
      fields.trackingRecordId &&
      !(await client.trackingRecord.findFirst({
        where: { id: fields.trackingRecordId, ...owned },
        select: { id: true },
      }))
    )
      throw new NotFoundException(
        'Tracking record not found for this beneficiary and period.',
      );
    if (fields.previousEvidenceId) {
      // A new version belongs to the same evidence: same owner, period,
      // attachments and type.
      const previous = await client.evidence.findFirst({
        where: {
          id: fields.previousEvidenceId,
          ...owned,
          planId: fields.planId ?? null,
          interviewId: fields.interviewId ?? null,
          trackingRecordId: fields.trackingRecordId ?? null,
          evidenceType: fields.evidenceType,
        },
      });
      if (!previous)
        throw new NotFoundException('Previous evidence not found.');
      // Only the latest version is replaced: two versions never share a number.
      const newer = await client.evidence.findFirst({
        where: { previousEvidenceId: previous.id },
        select: { id: true },
      });
      if (newer)
        throw new ConflictException(
          'The previous evidence already has a newer version; replace the latest one.',
        );
      const row = await client.evidence.create({
        data: { ...fields, version: previous.version + 1 },
      });
      return toEvidence(iesId, row);
    }
    const row = await client.evidence.create({ data: fields });
    return toEvidence(iesId, row);
  }

  async findById(iesId: string, id: string): Promise<Evidence | null> {
    const client = await this.tenants.forIes(iesId);
    const row = await client.evidence.findUnique({ where: { id } });
    return row ? toEvidence(iesId, row) : null;
  }

  async findAll(
    { iesId, beneficiaryId, periodId }: EvidenceFilter,
    { page, limit }: PaginationQueryDto,
  ): Promise<PageRows<Evidence>> {
    const client = await this.tenants.forIes(iesId);
    const where = { beneficiaryId, periodId };
    const [rows, total] = await Promise.all([
      client.evidence.findMany({
        where,
        orderBy: [{ uploadedAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      client.evidence.count({ where }),
    ]);
    return { data: rows.map((row) => toEvidence(iesId, row)), total };
  }
}

function toEvidence(iesId: string, row: EvidenceRow): Evidence {
  return {
    id: row.id,
    beneficiaryId: row.beneficiaryId,
    iesId,
    periodId: row.periodId,
    planId: row.planId,
    interviewId: row.interviewId,
    trackingRecordId: row.trackingRecordId,
    previousEvidenceId: row.previousEvidenceId,
    reviewComment: row.reviewComment,
    reviewedAt: row.reviewedAt,
    reviewedById: row.reviewedById,
    evidenceType: row.evidenceType,
    description: row.description,
    filePath: row.filePath,
    // The tenant enum also has EXCEL, which this API never stores.
    fileFormat: row.fileFormat as EvidenceFileFormat,
    sizeBytes: row.sizeBytes,
    fileHash: row.fileHash,
    version: row.version,
    status: row.status as EvidenceStatus,
    uploadedById: row.uploadedById,
    uploadedAt: row.uploadedAt,
  };
}
