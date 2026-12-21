// cspell:words xact hashtext
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type {
  EvidenceFileFormat,
  EvidenceStatus,
} from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { TenantPrismaService } from '../../../database/tenant-prisma.service.js';
import type {
  Evidence as EvidenceRow,
  Prisma as TenantPrisma,
} from '../../../generated/prisma-tenant/client.js';
import type { Evidence } from '../evidences.types.js';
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
    comment: string,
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
      const plan = await client.condonationPlan.findFirst({
        where: {
          id: fields.planId,
          beneficiaryId: fields.beneficiaryId,
          periodId: fields.periodId,
        },
        select: { id: true },
      });
      if (!plan)
        throw new NotFoundException(
          'Plan not found for this beneficiary and period.',
        );
    }
    if (fields.previousEvidenceId) {
      const previous = await client.evidence.findFirst({
        where: {
          id: fields.previousEvidenceId,
          beneficiaryId: fields.beneficiaryId,
          periodId: fields.periodId,
          planId: fields.planId ?? null,
          evidenceType: fields.evidenceType,
        },
      });
      if (!previous)
        throw new NotFoundException('Previous evidence not found.');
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
