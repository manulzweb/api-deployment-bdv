import { Module } from '@nestjs/common';
import { MODULE_METADATA } from '@nestjs/common/constants.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { CommonModule } from '../src/common/common.module.js';
import { ReportType, Role } from '../src/common/enums/index.js';
import { AuditLogger } from '../src/common/ports/audit-logger.js';
import { XLSX_CONTENT_TYPE } from '../src/common/utils/xlsx-writer.js';
import { ReportDataDao } from '../src/modules/reports/dao/report-data.dao.js';
import { ReportExportDao } from '../src/modules/reports/dao/report-export.dao.js';
import { ReportsController } from '../src/modules/reports/reports.controller.js';
import { ReportsModule } from '../src/modules/reports/reports.module.js';
import { ReportExportQueryService } from '../src/modules/reports/services/report-export-query.service.js';
import { ReportExportRequestService } from '../src/modules/reports/services/report-export-request.service.js';
import {
  InMemoryReportDataDao,
  InMemoryReportExportDao,
  RecordingAuditLogger,
} from './support/report-export-fakes.js';
import { TestApi } from './support/test-api.js';

const exportsDao = new InMemoryReportExportDao();
const dataDao = new InMemoryReportDataDao();
const audit = new RecordingAuditLogger();

/**
 * The real controller and services of ReportsModule over in-memory DAOs:
 * e2e proves the HTTP contract, test/reports.integration-spec.ts the
 * persistence. The worker is not started here.
 */
@Module({
  imports: [CommonModule],
  controllers: [ReportsController],
  providers: [
    ReportExportRequestService,
    ReportExportQueryService,
    { provide: ReportExportDao, useValue: exportsDao },
    { provide: ReportDataDao, useValue: dataDao },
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

  afterAll(() => api?.close());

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
    exportsDao.completeWith(id, new Uint8Array([80, 75, 3, 4]));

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
  });
});
