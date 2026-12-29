import { Injectable } from '@nestjs/common';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import {
  assertDataIsAvailable,
  iesMissingFromViews,
} from '../../../database/consolidated-views.js';
import { transactionClient } from '../../../database/transaction-client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import type { RiskPolicy } from '../risk.types.js';
import { riskPolicySchema } from '../schemas/risk-policy.schema.js';
import { PolicyDao } from './policy.dao.js';

function key(iesId: string | null) {
  return iesId === null ? 'global' : `ies:${iesId}`;
}

@Injectable()
export class PrismaPolicyDao extends PolicyDao {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  async iesExists(iesId: string, tx: Transaction) {
    return Boolean(
      await transactionClient(this.prisma, tx).ies.findUnique({
        where: { id: iesId },
        select: { id: true },
      }),
    );
  }
  async find(iesId: string | null, tx: Transaction) {
    const client = transactionClient(this.prisma, tx);
    const row = await client.riskPolicy.findUnique({
      where: { scope: key(iesId) },
    });
    return row ? riskPolicySchema.parse(row.settings) : null;
  }
  async store(iesId: string | null, settings: RiskPolicy, tx: Transaction) {
    const scope = key(iesId);
    await transactionClient(this.prisma, tx).riskPolicy.upsert({
      where: { scope },
      create: { scope, iesId, settings },
      update: { settings },
    });
  }
  async enqueue(iesId: string | null, tx: Transaction) {
    const client = transactionClient(this.prisma, tx);
    const [views] = await client.$queryRaw<
      { ready: boolean }[]
    >`SELECT to_regclass('public.v_tracking_records') IS NOT NULL AS ready`;
    const queued = views.ready ? await this.enqueueOpen(iesId, client) : 0;
    // After reading: the views stay locked, so no IES can leave them meanwhile.
    const missing = await iesMissingFromViews(this.prisma, tx);
    assertDataIsAvailable(missing.filter((id) => !iesId || id === iesId));
    return queued;
  }

  private enqueueOpen(
    iesId: string | null,
    client: ReturnType<typeof transactionClient>,
  ) {
    return client.$executeRaw`
 INSERT INTO public.risk_jobs (ies_id,beneficiary_id,period_id)
 SELECT s.ies_id,s.beneficiary_id,s.period_id FROM (
   SELECT ies_id,beneficiary_id,period_id FROM public.v_tracking_records
   UNION SELECT ies_id,beneficiary_id,period_id FROM public.v_self_reports
   UNION SELECT ies_id,beneficiary_id,period_id FROM public.v_interviews
   UNION SELECT ies_id,beneficiary_id,period_id FROM public.v_condonation_plans
 ) s JOIN public.academic_periods p ON p.id=s.period_id
 LEFT JOIN public.period_ies_configs i ON i.ies_id=s.ies_id AND i.period_id=s.period_id
 WHERE p.status='OPEN' AND NOT COALESCE(i.closed,false) AND (${iesId}::text IS NULL OR s.ies_id=${iesId})
 ORDER BY s.ies_id,s.beneficiary_id,s.period_id
 ON CONFLICT (ies_id,beneficiary_id,period_id) DO UPDATE SET available_at=now(),revision=gen_random_uuid(),
   attempts=0,failed_at=NULL,last_error=NULL`;
  }
}
