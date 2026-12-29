import { Injectable } from '@nestjs/common';
import { BeneficiaryStatus } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { TenantPrismaService } from '../../../database/tenant-prisma.service.js';
import { Prisma as TenantPrisma } from '../../../generated/prisma-tenant/client.js';
import { PERIOD_AUDIT_ENTITY } from '../../academic-periods/academic-periods.types.js';
import {
  TrackingGenerationDao,
  type GenerationTarget,
  type StudentWithoutRecord,
} from './tracking-generation.dao.js';
import type { TenantClient } from './tracking-row.js';

@Injectable()
export class PrismaTrackingGenerationDao extends TrackingGenerationDao {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenants: TenantPrismaService,
  ) {
    super();
  }

  findTargets(now: Date): Promise<GenerationTarget[]> {
    // An IES set aside is migrating: its turn comes when it is back.
    // GREATEST ignores the NULL of an IES without an extended deadline.
    return this.prisma.$queryRaw<GenerationTarget[]>`
      SELECT i.id AS "iesId", p.id AS "periodId"
        FROM public.academic_periods p
       CROSS JOIN public.ies i
        LEFT JOIN public.period_ies_configs c
          ON c.period_id = p.id AND c.ies_id = i.id
       WHERE p.status = 'OPEN'
         AND i.schema_name IS NOT NULL
         AND i.schema_unavailable_since IS NULL
         AND c.closed IS NOT TRUE
         AND GREATEST(p.grade_deadline, c.extended_deadline) >= ${now}
         AND NOT EXISTS (
               SELECT 1 FROM public.audit_logs a
                WHERE a.entity = ${PERIOD_AUDIT_ENTITY}
                  AND a.entity_id = p.id
                  AND a.action = 'PERIOD_REOPEN')
       ORDER BY p.start_date, i.id`;
  }

  async holdOpenPeriod(
    { iesId, periodId }: GenerationTarget,
    tx: Transaction,
  ): Promise<boolean> {
    const client = tx as TenantClient;
    // The period first and then its configuration, as the wellbeing writes do.
    const periods = await client.$queryRaw<{ status: string }[]>(
      TenantPrisma.sql`SELECT status::text AS status
        FROM public.academic_periods WHERE id = ${periodId} FOR SHARE`,
    );
    const configs = await client.$queryRaw<{ closed: boolean }[]>(
      TenantPrisma.sql`SELECT closed FROM public.period_ies_configs
        WHERE period_id = ${periodId} AND ies_id = ${iesId} FOR SHARE`,
    );
    return periods[0]?.status === 'OPEN' && !configs[0]?.closed;
  }

  async findStudentsWithoutRecord(
    { iesId, periodId }: GenerationTarget,
    { afterId, take }: { afterId?: string; take: number },
    tx: Transaction,
  ): Promise<StudentWithoutRecord[]> {
    // Schema name is validated by TenantPrismaService.
    const schema = TenantPrisma.raw(`"${await this.tenants.schemaOf(iesId)}"`);
    // SKIP LOCKED: waiting for a promotion, which also creates sheets, could
    // block both. Whoever is being changed now is left for the next run.
    return (tx as TenantClient).$queryRaw<StudentWithoutRecord[]>(
      TenantPrisma.sql`
        SELECT b.id, b.program_id AS "programId",
               b.current_semester AS "currentSemester"
          FROM ${schema}.beneficiaries b
         WHERE b.status::text = ${BeneficiaryStatus.ACTIVE}
           AND b.id > ${afterId ?? ''}
           AND NOT EXISTS (
                 SELECT 1 FROM ${schema}.tracking_records t
                  WHERE t.beneficiary_id = b.id AND t.period_id = ${periodId})
         ORDER BY b.id
         LIMIT ${take}
           FOR SHARE OF b SKIP LOCKED`,
    );
  }
}
