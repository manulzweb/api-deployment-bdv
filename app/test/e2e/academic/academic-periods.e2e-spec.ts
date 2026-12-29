import { Role } from '../../../src/common/enums/index.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AcademicPeriodsModule } from '../../../src/modules/academic-periods/academic-periods.module.js';
import {
  BEFORE_2027_PERIODS,
  startClockAt,
  stopClock,
} from '../../helpers/program-clock.js';
import { TestApi, type ApiSession } from '../../helpers/test-api.js';

describe('Academic periods (e2e)', () => {
  let api: TestApi;
  let admin: ApiSession;

  const periodBody = (code: string) => ({
    code,
    startDate: '2027-01-15',
    endDate: '2027-06-10T23:59:59Z',
    gradeDeadline: '2027-06-15',
  });
  const createPeriod = async (code: string): Promise<string> => {
    const response = await admin
      .post('/academic-periods', periodBody(code))
      .expect(201);
    return (response.body as { id: string }).id;
  };
  const createIes = async (taxId: string): Promise<string> => {
    const response = await admin
      .post('/ies', { name: 'University', taxId })
      .expect(201);
    return (response.body as { id: string }).id;
  };

  beforeAll(async () => {
    startClockAt(BEFORE_2027_PERIODS);
    api = await TestApi.start([AcademicPeriodsModule]);
    admin = await api.signInAs(Role.ADMIN);
  });

  afterAll(async () => {
    stopClock();
    await api?.close();
  });

  it('rejects requests without a token', async () => {
    const failure = await api.anonymous().get('/academic-periods').expect(401);
    expect(failure.body).toMatchObject({
      statusCode: 401,
      message: expect.anything(),
    });
  });

  it('supports the lifecycle for an administrator', async () => {
    const id = await createPeriod('2027-01');

    await admin.post('/academic-periods', periodBody('2027-01')).expect(409);
    await admin.post(`/academic-periods/${id}/open`).expect(200);
    await admin.post(`/academic-periods/${id}/close`).expect(200);
    await admin.post(`/academic-periods/${id}/reopen`, {}).expect(400);
    const reopened = await admin
      .post(`/academic-periods/${id}/reopen`, {
        reason: 'Correction',
        gradeDeadline: '2027-07-15',
        endDate: '2027-07-10',
      })
      .expect(200);
    expect(reopened.body).toMatchObject({ id, status: 'OPEN' });
  });

  it('answers 400 for invalid data', async () => {
    const failure = await admin
      .post('/academic-periods', { ...periodBody('X'), startDate: 'yesterday' })
      .expect(400);
    expect(failure.body).toMatchObject({
      statusCode: 400,
      message: expect.anything(),
    });
    await admin
      .post('/academic-periods', { ...periodBody('X'), endDate: '2026-01-01' })
      .expect(400);
    const id = await createPeriod('2027-02');
    await admin
      .patch(`/academic-periods/${id}`, { status: 'CLOSED' })
      .expect(400);
  });

  it('requires an IES operator to request closure and an administrator to approve', async () => {
    const own = await createIes('1');
    const other = await createIes('2');
    const id = await createPeriod('2027-03');
    await admin.post(`/academic-periods/${id}/open`).expect(200);
    const operator = await api.signInAs(Role.IES_OPERATOR, own);

    await operator.get(`/academic-periods/${id}`).expect(200);
    await operator.post('/academic-periods', periodBody('2027-04')).expect(403);
    await operator.post(`/academic-periods/${id}/close`).expect(403);
    await operator
      .post(`/academic-periods/${id}/ies/${other}/request-closure`)
      .expect(404);
    await operator
      .post(`/academic-periods/${id}/ies/${other}/close`)
      .expect(403);
    const closurePath = `/academic-periods/${id}/ies/${own}`;
    await operator.post(`${closurePath}/close`).expect(403);
    await operator.post(`${closurePath}/request-closure`).expect(200);
    await operator.post(`${closurePath}/request-closure`).expect(409);
    await operator
      .post(`${closurePath}/reject-closure`, { reason: 'No' })
      .expect(403);
    await admin.post(`${closurePath}/close`).expect(200);
    await admin.post(`${closurePath}/request-closure`).expect(403);
  });

  it('lists the closure requests of a period within the scope of the user', async () => {
    const own = await createIes('5');
    const other = await createIes('6');
    const id = await createPeriod('2027-09');
    await admin.post(`/academic-periods/${id}/open`).expect(200);
    const operator = await api.signInAs(Role.IES_OPERATOR, own);
    const otherOperator = await api.signInAs(Role.IES_OPERATOR, other);
    const base = `/academic-periods/${id}/ies`;

    await admin.get(`${base}/${own}`).expect(404);
    await operator.post(`${base}/${own}/request-closure`).expect(200);
    await admin
      .post(`${base}/${other}/extend-deadline`, {
        newDeadline: '2027-06-25',
        reason: 'Late grades',
      })
      .expect(200);

    const pending = await admin.get(`${base}?pendingClosure=true`).expect(200);
    expect(pending.body).toMatchObject({
      data: [{ iesId: own, closed: false }],
      meta: { total: 1 },
    });
    const all = await admin.get(base).expect(200);
    expect(all.body).toMatchObject({ meta: { total: 2 } });
    const mine = await otherOperator.get(base).expect(200);
    expect(mine.body).toMatchObject({
      data: [{ iesId: other }],
      meta: { total: 1 },
    });

    await operator.get(`${base}/${own}`).expect(200);
    await operator.get(`${base}/${other}`).expect(404);
    await admin.get('/academic-periods/missing/ies').expect(404);
    await api.anonymous().get(base).expect(401);
  });

  it('allows rejection followed by a new request', async () => {
    const iesId = await createIes('4');
    const id = await createPeriod('2027-06');
    await admin.post(`/academic-periods/${id}/open`).expect(200);
    const operator = await api.signInAs(Role.IES_OPERATOR, iesId);
    const path = `/academic-periods/${id}/ies/${iesId}`;

    await operator
      .post(`${path}/request-closure`, { reason: 'Complete' })
      .expect(200);
    await admin
      .post(`${path}/reject-closure`, { reason: 'Needs review' })
      .expect(200);
    await operator.post(`${path}/request-closure`).expect(200);
  });

  it('requires a future coherent calendar when reopening', async () => {
    const id = await createPeriod('2027-07');
    await admin.post(`/academic-periods/${id}/open`).expect(200);
    await admin.post(`/academic-periods/${id}/close`).expect(200);

    const failure = await admin
      .post(`/academic-periods/${id}/reopen`, {
        reason: 'Correction',
        gradeDeadline: '2020-01-01',
      })
      .expect(400);
    expect(failure.body).toMatchObject({
      statusCode: 400,
      message: expect.anything(),
    });
    await admin
      .post(`/academic-periods/${id}/reopen`, {
        reason: 'Correction',
        gradeDeadline: '2027-07-15',
        endDate: '2027-07-16',
      })
      .expect(400);
  });

  it('extends the deadline of an existing IES', async () => {
    const iesId = await createIes('3');
    const id = await createPeriod('2027-05');
    const body = { newDeadline: '2027-06-25', reason: 'Request' };

    await admin
      .post(`/academic-periods/${id}/ies/missing/extend-deadline`, body)
      .expect(404);
    const updated = await admin
      .post(`/academic-periods/${id}/ies/${iesId}/extend-deadline`, body)
      .expect(200);
    expect(updated.body).toMatchObject({
      iesId,
      periodId: id,
      extendedDeadline: '2027-06-26T04:59:59.999Z',
    });
  });
});
