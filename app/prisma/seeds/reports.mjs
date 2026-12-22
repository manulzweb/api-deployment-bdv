import { randomUUID } from 'node:crypto';
import { buffer } from 'node:stream/consumers';
import assert from 'node:assert/strict';
import { ConfigService } from '@nestjs/config';
import { unzipSync, strFromU8 } from 'fflate';
import { DatabasePool } from '../../dist/database/database-pool.js';
import { PrismaService } from '../../dist/database/prisma.service.js';
import { PrismaAuditLogger } from '../../dist/database/prisma-audit-logger.js';
import { LocalReportFileStorage } from '../../dist/modules/storage/local-report-file-storage.js';
import { PrismaReportDataDao } from '../../dist/modules/reports/dao/prisma-report-data.dao.js';
import { PrismaReportExportDao } from '../../dist/modules/reports/dao/prisma-report-export.dao.js';
import { ReportExportRunner } from '../../dist/modules/reports/services/report-export-runner.service.js';
import { admin, supervisor, periods } from './catalog.mjs';

// Lease only the new demo export. Never dequeue somebody else's work or send notices.
export async function reports(client) {
  const config = new ConfigService(process.env);
  const pool = new DatabasePool(config);
  const db = new PrismaService(pool);
  try {
    const files = new LocalReportFileStorage(config);
    await files.onModuleInit();
    const exports = new PrismaReportExportDao(db);
    const runner = new ReportExportRunner(
      exports,
      new PrismaReportDataDao(db),
      new PrismaAuditLogger(db),
      files,
    );
    for (const [ownerId, ownerRole] of [
      [admin, 'ADMIN'],
      [supervisor, 'SUPERVISOR'],
    ]) {
      for (const p of periods.slice(6)) {
        for (const reportType of [
          'COMPLIANCE',
          'GRADES',
          'RISK',
          'CONDONATION_PLANS',
        ]) {
          const filters = { reportType, periodId: p.id };
          const existing = await client.query(
            "select id from report_exports where owner_id=$1 and filters=$2 and status='READY' and finished_at>now()-interval '24 hours' order by finished_at desc limit 1",
            [ownerId, filters],
          );
          let id = existing.rows[0]?.id;
          if (!id) {
            id = randomUUID();
            const leaseId = randomUUID();
            await client.query(
              `insert into report_exports(id,owner_id,owner_role,filters,status,lease_id,started_at,attempts) values($1,$2,$3,$4,'RUNNING',$5,now(),1)`,
              [id, ownerId, ownerRole, filters, leaseId],
            );
            const lease = {
              id,
              ownerId,
              ownerRole,
              filters,
              leaseId,
              attempts: 1,
              status: 'RUNNING',
            };
            try {
              await runner.run(lease);
            } catch (e) {
              await exports.markFailed(lease);
              throw e;
            }
          }
          const bytes = await buffer(await files.open(id));
          const sheet = strFromU8(unzipSync(bytes)['xl/worksheets/sheet1.xml']);
          assert(
            sheet.includes('Valentina') ||
              !(
                await client.query(
                  "select 1 from public.ies where id='demo-uninorte'",
                )
              ).rowCount,
          );
          console.log(
            ownerRole,
            p.code,
            reportType,
            (sheet.match(/<row r=/g) || []).length - 4,
          );
        }
      }
    }
  } finally {
    await db.$disconnect();
    await pool.end();
  }
}
