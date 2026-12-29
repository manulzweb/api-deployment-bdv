// cspell:words pkey
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import {
  BeneficiaryStatus,
  BeneficiaryStatusCause,
} from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  IesSchemaNotFoundError,
  TenantPrismaService,
} from '../../../database/tenant-prisma.service.js';
import { Prisma } from '../../../generated/prisma/client.js';
import { Prisma as TenantPrisma } from '../../../generated/prisma-tenant/client.js';
import type {
  BeneficiaryStatus as TenantBeneficiaryStatus,
  BeneficiaryStatusCause as TenantBeneficiaryStatusCause,
} from '../../../generated/prisma-tenant/client.js';
import type {
  Beneficiary,
  BeneficiaryStatusChange,
} from '../beneficiaries.types.js';
import {
  beneficiaryRowSchema,
  type BeneficiaryRow,
} from './beneficiary-row.schema.js';
import {
  BeneficiaryNotFoundError,
  BeneficiaryDao,
  DuplicateDocumentNumberError,
  StaleBeneficiaryStatusError,
  type BeneficiaryChanges,
  type BeneficiaryFilter,
  type BeneficiaryRows,
  type NewBeneficiary,
} from './beneficiary.dao.js';
import type { ProgramReference } from '../program-directory.js';
import { calendarDateToUtcDate, dateToCalendarDate } from './calendar-date.js';

/** Unique indexes that reject a document number already registered. */
const DOCUMENT_UNIQUE_INDEXES = [
  'beneficiaries_document_number_key',
  'beneficiary_index_pkey',
] as const;

/** How the driver adapter reports which unique index a write violated. */
const documentViolationSchema = z.object({
  driverAdapterError: z.object({
    cause: z.object({
      kind: z.literal('UniqueConstraintViolation'),
      constraint: z.object({ index: z.enum(DOCUMENT_UNIQUE_INDEXES) }),
    }),
  }),
});

/** Reason of the single history row written when a beneficiary is created. */
const INITIAL_HISTORY_REASON = 'Initial registration';

/** Shape shared by a tenant row and a row of the consolidated view. */
interface StoredBeneficiary {
  id: string;
  fullName: string;
  documentNumber: string;
  email: string;
  phone: string;
  sex: string;
  originSchool: string;
  programId: string;
  currentSemester: number;
  admissionDate: Date | string;
  cohortYear: number;
  status: string;
  statusCause: string | null;
  createdAt: Date;
  updatedAt: Date;
}

type TenantClient = TenantPrisma.TransactionClient;

/**
 * Beneficiaries stored in the schema of their IES. Writes use the tenant
 * client; the consolidated view and the global document index use the public
 * client, because a global user can see every IES.
 */
@Injectable()
export class PrismaBeneficiaryDao extends BeneficiaryDao {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenants: TenantPrismaService,
  ) {
    super();
  }

  async create(data: NewBeneficiary, tx?: Transaction): Promise<Beneficiary> {
    const { changedById, ...fields } = data;
    return this.onTenant(data.iesId, tx, async (client) => {
      const created = await this.insertRow(client, fields);
      await client.beneficiaryStatusHistory.create({
        data: {
          beneficiaryId: created.id,
          previousStatus: null,
          newStatus: tenantStatus(created.status),
          cause: tenantCause(created.statusCause),
          reason: INITIAL_HISTORY_REASON,
          effectiveDate: calendarDateToUtcDate(fields.admissionDate),
          changedById,
        },
      });
      return toBeneficiary(data.iesId, created);
    });
  }

  async findById(id: string, tx?: Transaction): Promise<Beneficiary | null> {
    const iesId = await this.tenants.findIesIdOfBeneficiary(id, tx);
    if (!iesId) return null;

    return this.onTenant(iesId, tx, async (client) => {
      const row = await client.beneficiary.findUnique({ where: { id } });
      return row ? toBeneficiary(iesId, row) : null;
    });
  }

  async findByIdForUpdate(
    id: string,
    tx: Transaction,
  ): Promise<Beneficiary | null> {
    const iesId = await this.tenants.findIesIdOfBeneficiary(id, tx);
    if (!iesId) return null;

    const client = tx as TenantClient;
    const schema = await this.tenants.schemaOf(iesId);
    // Schema name is validated by TenantPrismaService; raw SQL locks the row.
    // NO KEY: rows that only point to the beneficiary, such as an alert, can
    // still be written by who holds the sheet this transaction waits for.
    await client.$queryRaw(
      TenantPrisma.sql`SELECT 1 FROM ${TenantPrisma.raw(`"${schema}"`)}."beneficiaries" WHERE "id" = ${id} FOR NO KEY UPDATE`,
    );
    const row = await client.beneficiary.findUnique({ where: { id } });
    return row ? toBeneficiary(iesId, row) : null;
  }

  async findProgramForShare(
    programId: string,
    tx: Transaction,
  ): Promise<ProgramReference | null> {
    const rows = await (tx as TenantClient).$queryRaw<ProgramReference[]>(
      TenantPrisma.sql`
        SELECT id, ies_id AS "iesId", active,
               duration_semesters AS "durationSemesters"
          FROM public.programs WHERE id = ${programId}
         FOR SHARE`,
    );
    return rows[0] ?? null;
  }

  async isIesReady(iesId: string): Promise<boolean> {
    try {
      await this.tenants.forIes(iesId);
      return true;
    } catch (error) {
      if (
        error instanceof IesSchemaNotFoundError &&
        error.problem === 'has no schema yet'
      ) {
        return false;
      }
      throw error;
    }
  }

  /** The document index is public; the tenant transaction cannot reach it. */
  async isDocumentNumberRegistered(documentNumber: string): Promise<boolean> {
    const entry = await this.prisma.beneficiaryIndex.findFirst({
      where: {
        documentNumber: {
          in: [
            documentNumber,
            /^\d+$/.test(documentNumber)
              ? documentNumber.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
              : documentNumber,
          ],
        },
      },
      select: { beneficiaryId: true },
    });
    return entry !== null;
  }

  async findAll(
    filter: BeneficiaryFilter,
    { page, limit }: PaginationQueryDto,
  ): Promise<BeneficiaryRows> {
    // A schema may not exist yet, in which case the view has not been built.
    const [{ found }] = await this.prisma.$queryRaw<{ found: boolean }[]>`
      SELECT to_regclass('public.v_beneficiaries') IS NOT NULL AS found`;
    if (!found) return { data: [], total: 0 };

    const where = toWhere(filter);
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<unknown[]>(Prisma.sql`
        SELECT * FROM public.v_beneficiaries
        ${where}
        ORDER BY ${orderBy(filter)}
        LIMIT ${limit} OFFSET ${(page - 1) * limit}`),
      this.prisma.$queryRaw<{ count: bigint }[]>(Prisma.sql`
        SELECT COUNT(*)::bigint AS count FROM public.v_beneficiaries ${where}`),
    ]);

    return {
      data: beneficiaryRowSchema.array().parse(rows).map(fromViewRow),
      total: Number(totals[0]?.count ?? 0),
    };
  }

  async update(
    id: string,
    changes: BeneficiaryChanges,
    tx: Transaction,
  ): Promise<Beneficiary> {
    return this.onBeneficiary(id, tx, async (client, iesId) => {
      const row = await client.beneficiary.update({
        where: { id },
        data: toUpdateData(changes),
      });
      return toBeneficiary(iesId, row);
    });
  }

  async updateSemester(
    id: string,
    currentSemester: number,
    tx: Transaction,
  ): Promise<Beneficiary> {
    return this.onBeneficiary(id, tx, async (client, iesId) => {
      const row = await client.beneficiary.update({
        where: { id },
        data: { currentSemester },
      });
      return toBeneficiary(iesId, row);
    });
  }

  async changeStatus(
    id: string,
    change: BeneficiaryStatusChange,
    tx: Transaction,
  ): Promise<Beneficiary> {
    return this.onBeneficiary(id, tx, async (client, iesId) => {
      // The compare-and-set is the guard: a stale status writes nothing.
      const { count } = await client.beneficiary.updateMany({
        where: {
          id,
          status: tenantStatus(change.previousStatus),
          statusCause: tenantCause(change.previousCause),
        },
        data: {
          status: tenantStatus(change.newStatus),
          statusCause: tenantCause(change.newCause),
          updatedAt: new Date(),
        },
      });
      if (count === 0) throw new StaleBeneficiaryStatusError();

      await client.beneficiaryStatusHistory.create({
        data: {
          beneficiaryId: id,
          previousStatus: tenantStatus(change.previousStatus),
          newStatus: tenantStatus(change.newStatus),
          cause: tenantCause(change.newCause),
          reason: change.reason,
          effectiveDate: calendarDateToUtcDate(change.effectiveDate),
          changedById: change.changedById,
        },
      });

      const row = await client.beneficiary.findUniqueOrThrow({ where: { id } });
      return toBeneficiary(iesId, row);
    });
  }

  private async insertRow(
    client: TenantClient,
    fields: Omit<NewBeneficiary, 'iesId' | 'changedById'>,
  ) {
    try {
      return await client.beneficiary.create({
        data: {
          fullName: fields.fullName,
          documentNumber: fields.documentNumber,
          email: fields.email,
          phone: fields.phone,
          sex: fields.sex,
          originSchool: fields.originSchool,
          programId: fields.programId,
          currentSemester: fields.currentSemester,
          admissionDate: calendarDateToUtcDate(fields.admissionDate),
          cohortYear: fields.cohortYear,
          status: tenantStatus(fields.status),
          statusCause: tenantCause(fields.statusCause),
        },
      });
    } catch (error) {
      // The trigger of public.beneficiary_index may raise the conflict too.
      if (isDocumentUniqueViolation(error)) {
        throw new DuplicateDocumentNumberError();
      }
      throw error;
    }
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

  private async onBeneficiary<T>(
    id: string,
    tx: Transaction,
    work: (client: TenantClient, iesId: string) => Promise<T>,
  ): Promise<T> {
    const iesId = await this.tenants.findIesIdOfBeneficiary(id, tx);
    if (!iesId) throw new BeneficiaryNotFoundError(id);
    return this.onTenant(iesId, tx, (client) => work(client, iesId));
  }
}

function orderBy({ sortBy, direction }: BeneficiaryFilter): Prisma.Sql {
  if (!sortBy) return Prisma.sql`full_name, id`;
  const columns = {
    institution: Prisma.sql`(SELECT lower(i.name) FROM public.ies i WHERE i.id = v_beneficiaries.ies_id)`,
    program: Prisma.sql`(SELECT lower(p.name) FROM public.programs p WHERE p.id = v_beneficiaries.program_id)`,
    semester: Prisma.sql`current_semester`,
    cohortYear: Prisma.sql`cohort_year`,
  };
  const order = direction === 'desc' ? Prisma.sql`DESC` : Prisma.sql`ASC`;
  return Prisma.sql`${columns[sortBy]} ${order} NULLS LAST, full_name, id`;
}

/** Builds the parameterized filter of the consolidated view. */
function toWhere({
  inactiveOnly,
  iesId,
  programId,
  status,
  cohortYear,
  sex,
  search,
}: BeneficiaryFilter): Prisma.Sql {
  const conditions: Prisma.Sql[] = [];
  if (iesId !== undefined) conditions.push(Prisma.sql`ies_id = ${iesId}`);
  if (programId !== undefined)
    conditions.push(Prisma.sql`program_id = ${programId}`);
  if (inactiveOnly)
    conditions.push(Prisma.sql`status <> ${BeneficiaryStatus.ACTIVE}`);
  if (status !== undefined) conditions.push(Prisma.sql`status = ${status}`);
  if (cohortYear !== undefined)
    conditions.push(Prisma.sql`cohort_year = ${cohortYear}`);
  if (sex !== undefined) conditions.push(Prisma.sql`sex = ${sex}`);
  if (search !== undefined) {
    const pattern = likePattern(search);
    conditions.push(Prisma.sql`
      (full_name ILIKE ${pattern}
       OR document_number ILIKE ${pattern}
       OR email ILIKE ${pattern})`);
  }

  return conditions.length
    ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}`
    : Prisma.sql``;
}

/** Makes the search literal: nothing the user typed is a LIKE wildcard. */
function likePattern(search: string): string {
  return `%${search.replace(/[\\%_]/g, '\\$&')}%`;
}

function toUpdateData(
  changes: BeneficiaryChanges,
): TenantPrisma.BeneficiaryUpdateInput {
  const { admissionDate, ...rest } = changes;
  return {
    ...rest,
    ...(admissionDate !== undefined && {
      admissionDate: calendarDateToUtcDate(admissionDate),
    }),
  };
}

function tenantStatus(status: string): TenantBeneficiaryStatus {
  return status as TenantBeneficiaryStatus;
}

function tenantCause(
  cause: string | null,
): TenantBeneficiaryStatusCause | null {
  return cause as TenantBeneficiaryStatusCause | null;
}

/**
 * Only the two indexes that hold the document number mean a duplicate
 * document: the one of the tenant table and the primary key of
 * public.beneficiary_index, which the sync trigger fills. Any other unique
 * violation is a different problem and must not answer as a duplicate.
 */
function isDocumentUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    documentViolationSchema.safeParse(error.meta).success
  );
}

function toBeneficiary(iesId: string, row: StoredBeneficiary): Beneficiary {
  return {
    id: row.id,
    iesId,
    fullName: row.fullName,
    documentNumber: row.documentNumber,
    email: row.email,
    phone: row.phone,
    sex: row.sex as Beneficiary['sex'],
    originSchool: row.originSchool,
    programId: row.programId,
    currentSemester: row.currentSemester,
    admissionDate:
      row.admissionDate instanceof Date
        ? dateToCalendarDate(row.admissionDate)
        : row.admissionDate,
    cohortYear: row.cohortYear,
    status: row.status as BeneficiaryStatus,
    statusCause: row.statusCause as BeneficiaryStatusCause | null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function fromViewRow(row: BeneficiaryRow): Beneficiary {
  return toBeneficiary(row.ies_id, {
    id: row.id,
    fullName: row.full_name,
    documentNumber: row.document_number,
    email: row.email,
    phone: row.phone,
    sex: row.sex,
    originSchool: row.origin_school,
    programId: row.program_id,
    currentSemester: row.current_semester,
    admissionDate: row.admission_date,
    cohortYear: row.cohort_year,
    status: row.status,
    statusCause: row.status_cause,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}
