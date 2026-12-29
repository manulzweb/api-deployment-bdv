import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { MODULE_METADATA } from '@nestjs/common/constants.js';
import { ConfigService } from '@nestjs/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../../src/app.module.js';
import { CommonModule } from '../../../src/common/common.module.js';
import {
  ReportType,
  Role,
  UserStatus,
} from '../../../src/common/enums/index.js';
import { AuditLogger } from '../../../src/common/ports/audit-logger.js';
import { ReportFileStorage } from '../../../src/common/ports/report-file-storage.js';
import { REPORT_STORAGE_DIR_ENV } from '../../../src/config/report-exports.js';
import { REPORT_COLUMNS } from '../../../src/modules/reports/mapper/report-columns.js';
import { LocalReportFileStorage } from '../../../src/modules/storage/local-report-file-storage.js';
import { XLSX_CONTENT_TYPE } from '../../../src/common/utils/xlsx-writer.js';
import { ReportDataDao } from '../../../src/modules/reports/dao/report-data.dao.js';
import { ReportExportDao } from '../../../src/modules/reports/dao/report-export.dao.js';
import { ReportsController } from '../../../src/modules/reports/reports.controller.js';
import { ReportsModule } from '../../../src/modules/reports/reports.module.js';
import { ReportExportRunner } from '../../../src/modules/reports/services/report-export-runner.service.js';
import { ReportExportQueryService } from '../../../src/modules/reports/services/report-export-query.service.js';
import { ReportExportRequestService } from '../../../src/modules/reports/services/report-export-request.service.js';
import {
  InMemoryReportDataDao,
  InMemoryReportExportDao,
  RecordingAuditLogger,
} from '../../fakes/report-export-fakes.js';
import { RecordingJobQueue } from '../../fakes/recording-ports.js';
import { TestApi } from '../../helpers/test-api.js';
import { JobQueue } from '../../../src/common/ports/job-queue.js';

const exportsDao = new InMemoryReportExportDao();
const dataDao = new InMemoryReportDataDao();
const audit = new RecordingAuditLogger();
const reportRoot = mkdtempSync(join(tmpdir(), 'bdv-report-e2e-'));
const reportFiles = new LocalReportFileStorage(
  new ConfigService({ [REPORT_STORAGE_DIR_ENV]: reportRoot }),
);
const runner = new ReportExportRunner(
  exportsDao,
  dataDao,
  new RecordingAuditLogger(),
  reportFiles,
);

/**
 * The real controller and services of ReportsModule over in-memory DAOs:
 * e2e proves the HTTP contract, test/reports.integration-spec.ts the
 * persistence. The worker is not started here: the test runs the generator itself, over a
 * temporary folder, to follow the file until it is deleted.
 */
@Module({
  imports: [CommonModule],
  controllers: [ReportsController],
  providers: [
    ReportExportRequestService,
    ReportExportQueryService,
    { provide: ReportFileStorage, useValue: reportFiles },
    { provide: ReportExportDao, useValue: exportsDao },
    { provide: ReportDataDao, useValue: dataDao },
    { provide: JobQueue, useClass: RecordingJobQueue },
  ],
})
class ReportRoutesModule {}

describe('ReportsModule registration', () => {
  it('is served by the application with its controller', () => {
    const controllers: unknown[] =
      Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, ReportsModule) ?? [];
    const appImports: unknown[] =
      Reflect.getMetadata(MODULE_METADATA.IMPORTS, AppModule) ?? [];

    expect(appImports).toContain(ReportsModule);
    expect(controllers).toContain(ReportsController);
  });
});

describe('Report exports (e2e)', () => {
  let api: TestApi;

  beforeAll(async () => {
    api = await TestApi.start([ReportRoutesModule], (builder) =>
      builder.overrideProvider(AuditLogger).useValue(audit),
    );
  });

  afterAll(async () => {
    await api?.close();
    rmSync(reportRoot, { recursive: true, force: true });
  });

  it('answers 401 without a token', async () => {
    const anonymous = api.anonymous();
    expect((await anonymous.get('/report-exports')).status).toBe(401);
    expect(
      (
        await anonymous.post('/report-exports', {
          reportType: ReportType.GRADES,
        })
      ).status,
    ).toBe(401);
    expect((await anonymous.get('/report-exports/x/file')).status).toBe(401);
  });

  it('answers 403 to a student', async () => {
    const student = await api.signInAsStudent('b1', 'ies-a');

    await student
      .post('/report-exports', { reportType: ReportType.GRADES })
      .expect(403);
    await student.get('/report-exports').expect(403);
  });

  it('answers 400 to an unknown report or a filter outside the contract', async () => {
    const admin = await api.signInAs(Role.ADMIN);

    await admin.post('/report-exports', { reportType: 'SECRETS' }).expect(400);
    await admin
      .post('/report-exports', { reportType: ReportType.GRADES, status: 'X' })
      .expect(400);
  });

  it('queues an export, rejects a second one and keeps the file unavailable', async () => {
    const admin = await api.signInAs(Role.ADMIN);

    const created = await admin
      .post('/report-exports', { reportType: ReportType.COMPLIANCE })
      .expect(201);
    const { id, status, fileUrl } = created.body as {
      id: string;
      status: string;
      fileUrl: string | null;
    };
    expect(status).toBe('PENDING');
    expect(fileUrl).toBeNull();

    await admin
      .post('/report-exports', { reportType: ReportType.GRADES })
      .expect(409);
    await admin.get(`/report-exports/${id}`).expect(200);
    await admin.get(`/report-exports/${id}/file`).expect(409);
  });

  it('fixes the IES of an operator and hides foreign ones with 404', async () => {
    const operator = await api.signInAs(Role.IES_OPERATOR, 'ies-a');

    await operator
      .post('/report-exports', {
        reportType: ReportType.RISK,
        iesId: 'ies-b',
      })
      .expect(404);
    const created = await operator
      .post('/report-exports', { reportType: ReportType.RISK })
      .expect(201);

    expect((created.body as { filters: { iesId: string } }).filters.iesId).toBe(
      'ies-a',
    );
  });

  it('serves the file of the owner only, records the download and leaves no path with a document', async () => {
    const owner = await api.signInAs(Role.SUPERVISOR);
    const stranger = await api.signInAs(Role.SUPERVISOR);
    const created = await owner
      .post('/report-exports', { reportType: ReportType.CONDONATION_PLANS })
      .expect(201);
    const { id } = created.body as { id: string };
    await generate(id);

    await stranger.get(`/report-exports/${id}`).expect(404);
    await stranger.get(`/report-exports/${id}/file`).expect(404);
    expect(audit.entries).toHaveLength(0);

    const file = await owner.get(`/report-exports/${id}/file`).expect(200);
    expect(file.headers['content-type']).toContain(XLSX_CONTENT_TYPE);
    expect(file.headers['cache-control']).toBe('private, no-store');
    expect(file.headers['content-disposition']).toMatch(
      /^attachment; filename="condonation_plans-\d{4}-\d{2}-\d{2}\.xlsx"$/,
    );
    expect(audit.entries).toEqual([
      expect.objectContaining({
        action: 'REPORT_DOWNLOAD',
        entityId: id,
      }),
    ]);
    // Served, so deleted: nothing of the report stays on the volume.
    await waitUntil(() => readdirSync(reportRoot).length === 0);
  });

  it('writes the file to the volume, serves it once, deletes it and answers 410 afterwards', async () => {
    const owner = await api.signInAs(Role.SUPERVISOR);
    const stranger = await api.signInAs(Role.SUPERVISOR);
    const created = await owner
      .post('/report-exports', { reportType: ReportType.CONDONATION_PLANS })
      .expect(201);
    const { id } = created.body as { id: string };
    await generate(id);
    const path = join(reportRoot, `${id}.xlsx`);
    expect(existsSync(path)).toBe(true);
    expect(readdirSync(reportRoot)).toEqual([`${id}.xlsx`]);

    const file = await owner
      .get(`/report-exports/${id}/file`)
      .buffer(true)
      .parse((response, done) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect((file.body as Buffer).subarray(0, 2).toString()).toBe('PK');

    await waitUntil(() => !existsSync(path));
    expect(
      (await owner.get(`/report-exports/${id}`).expect(200)).body as {
        status: string;
        fileUrl: string | null;
      },
    ).toMatchObject({ status: 'DELIVERED', fileUrl: null });
    const second = await owner.get(`/report-exports/${id}/file`).expect(410);
    expect(JSON.stringify(second.body)).toContain('already downloaded');
    await stranger.get(`/report-exports/${id}/file`).expect(404);
  });
});

/** Runs the generation of an export as the worker would. */
async function generate(id: string): Promise<void> {
  const lease = await exportsDao.claim(id);
  if (!lease) throw new Error(`Export ${id} is not pending.`);
  dataDao.rows = [
    [
      'Ana',
      ...Array<null>(REPORT_COLUMNS[lease.filters.reportType].length - 1).fill(
        null,
      ),
    ],
  ];
  exportsDao.requesters.set(lease.ownerId, {
    name: 'Owner',
    email: 'owner@example.com',
    role: lease.ownerRole,
    status: UserStatus.ACTIVE,
    iesId: null,
  });
  await runner.run(lease);
}

/** The delete runs when the response finishes, a moment after the client got it. */
async function waitUntil(done: () => boolean): Promise<void> {
  for (let tries = 0; tries < 50 && !done(); tries++) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  expect(done()).toBe(true);
}
