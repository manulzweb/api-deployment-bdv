import { Global, Module } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  FollowUpStatus,
  RiskLevel,
  Role,
} from '../../../src/common/enums/index.js';
import { TenantTransactionRunner } from '../../../src/common/ports/tenant-transaction-runner.js';
import { RiskOverviewDao } from '../../../src/modules/risk/dao/risk-overview.dao.js';
import { RiskOverviewModule } from '../../../src/modules/risk/risk-overview.module.js';
import { InMemoryRiskOverviewDao } from '../../fakes/in-memory-risk-overview.js';
import { FakeTenantTransactionRunner } from '../../fakes/recording-ports.js';
import { TestApi, type ApiSession } from '../../helpers/test-api.js';

@Global()
@Module({
  providers: [
    {
      provide: TenantTransactionRunner,
      useValue: new FakeTenantTransactionRunner(),
    },
  ],
  exports: [TenantTransactionRunner],
})
class FakeTenantModule {}

describe('Alerts and student risk (e2e)', () => {
  const dao = new InMemoryRiskOverviewDao();
  let api: TestApi;
  let admin: ApiSession;
  let supervisor: ApiSession;
  let operator: ApiSession;
  let student: ApiSession;

  const alertOf = (id: string, iesId: string) => ({
    id,
    iesId,
    iesName: iesId,
    beneficiaryId: `student-${id}`,
    studentName: 'Student',
    alertType: 'RISK_ESCALATION',
    reason: 'Overall risk is HIGH.',
    status: FollowUpStatus.OPEN,
    createdAt: new Date('2027-03-01T10:00:00Z'),
    closedAt: null,
    closingReason: null,
  });

  beforeAll(async () => {
    api = await TestApi.start(
      [FakeTenantModule, RiskOverviewModule],
      (builder) => builder.overrideProvider(RiskOverviewDao).useValue(dao),
    );
    admin = await api.signInAs(Role.ADMIN);
    supervisor = await api.signInAs(Role.SUPERVISOR);
    operator = await api.signInAs(Role.IES_OPERATOR, 'ies-a');
    student = await api.signInAs(Role.STUDENT, 'ies-a', 'student-own');
    dao.storedAlerts.push(alertOf('own', 'ies-a'), alertOf('other', 'ies-b'));
    for (const iesId of ['ies-a', 'ies-b']) {
      dao.storedStudents.push({
        beneficiaryId: `student-${iesId}`,
        studentName: 'Student',
        iesId,
        iesName: iesId,
        programId: 'program',
        currentSemester: 2,
        level: RiskLevel.HIGH,
        trend: null,
        dimensions: { OVERALL: RiskLevel.HIGH },
      });
    }
  });

  afterAll(() => api?.close());

  it('keeps students out of every route', async () => {
    await student.get('/alerts').expect(403);
    await student.get('/dashboard/students').expect(403);
    await student
      .post('/alerts/own/close', { reason: 'Nothing to do' })
      .expect(403);
  });

  it('limits an IES operator to its institution', async () => {
    const alerts = await operator.get('/alerts').expect(200);
    expect(alerts.body.meta.total).toBe(1);
    expect(alerts.body.data[0]).toMatchObject({
      id: 'own',
      createdAt: '2027-03-01T10:00:00.000Z',
    });
    const students = await operator.get('/dashboard/students').expect(200);
    expect(students.body.meta.total).toBe(1);
    await operator.get('/alerts?iesId=ies-b').expect(404);
    await operator.get('/dashboard/students?iesId=ies-b').expect(404);
    await operator
      .post('/alerts/other/close', { reason: 'Not mine' })
      .expect(404);
  });

  it('lets global roles read and rejects unknown filters', async () => {
    const all = await supervisor.get('/dashboard/students').expect(200);
    expect(all.body.meta.total).toBe(2);
    await supervisor
      .post('/alerts/other/close', { reason: 'Read only role' })
      .expect(403);
    await admin.get('/dashboard/students?level=URGENT').expect(400);
  });

  it('pages the history of an alert within the scope', async () => {
    dao.storedHistory.push({
      alertId: 'own',
      id: 'entry',
      riskAssessmentId: null,
      level: RiskLevel.HIGH,
      reason: 'Overall risk is HIGH.',
      createdAt: new Date('2027-03-01T10:00:00Z'),
    });
    const history = await operator.get('/alerts/own/history').expect(200);
    expect(history.body).toMatchObject({
      data: [{ id: 'entry', createdAt: '2027-03-01T10:00:00.000Z' }],
      meta: { total: 1 },
    });
    await supervisor.get('/alerts/other/history').expect(200);
    await operator.get('/alerts/other/history').expect(404);
    await operator.get('/alerts/unknown/history').expect(404);
    await student.get('/alerts/own/history').expect(403);
  });

  it('closes an alert once, with its reason', async () => {
    await operator.post('/alerts/own/close', {}).expect(400);
    await admin.post('/alerts/unknown/close', { reason: 'None' }).expect(404);
    const closed = await operator
      .post('/alerts/own/close', { reason: 'Interview held' })
      .expect(200);
    expect(closed.body).toMatchObject({
      status: 'CLOSED',
      closingReason: 'Interview held',
    });
    await operator.post('/alerts/own/close', { reason: 'Again' }).expect(409);
    const list = await admin.get('/alerts?status=CLOSED').expect(200);
    expect(list.body.meta.total).toBe(1);
  });
});
