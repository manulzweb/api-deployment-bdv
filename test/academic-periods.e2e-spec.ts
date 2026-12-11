import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AcademicPeriodsModule } from '../src/modules/academic-periods/academic-periods.module.js';
import { Role } from '../src/modules/auth/index.js';
import { TestApi, type ApiSession } from './support/test-api.js';

describe('Academic periods (e2e)', () => {
  let api: TestApi;
  let admin: ApiSession;

  const periodBody = (code: string) => ({
    code,
    startDate: '2027-01-15',
    endDate: '2027-06-30T23:59:59Z',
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
    api = await TestApi.start([AcademicPeriodsModule]);
    admin = await api.signInAs(Role.ADMIN);
  });

  afterAll(() => api?.close());

  it('rejects requests without a token', async () => {
    await api.anonymous().get('/academic-periods').expect(401);
  });

  it('supports the lifecycle for an administrator', async () => {
    const id = await createPeriod('2027-01');

    await admin.post('/academic-periods', periodBody('2027-01')).expect(409);
    await admin.post(`/academic-periods/${id}/open`).expect(200);
    await admin.post(`/academic-periods/${id}/close`).expect(200);
    await admin.post(`/academic-periods/${id}/reopen`, {}).expect(400);
    const reopened = await admin
      .post(`/academic-periods/${id}/reopen`, { reason: 'Correction' })
      .expect(200);
    expect(reopened.body).toMatchObject({ id, status: 'OPEN' });
  });

  it('answers 400 for invalid data', async () => {
    await admin
      .post('/academic-periods', { ...periodBody('X'), startDate: 'yesterday' })
      .expect(400);
    await admin
      .post('/academic-periods', { ...periodBody('X'), endDate: '2026-01-01' })
      .expect(400);
    const id = await createPeriod('2027-02');
    await admin
      .patch(`/academic-periods/${id}`, { status: 'CLOSED' })
      .expect(400);
  });

  it('lets an operator close the period only for their own IES', async () => {
    const own = await createIes('1');
    const other = await createIes('2');
    const id = await createPeriod('2027-03');
    await admin.post(`/academic-periods/${id}/open`).expect(200);
    const operator = await api.signInAs(Role.IES_OPERATOR, own);

    await operator.get(`/academic-periods/${id}`).expect(200);
    await operator.post('/academic-periods', periodBody('2027-04')).expect(403);
    await operator.post(`/academic-periods/${id}/close`).expect(403);
    await operator
      .post(`/academic-periods/${id}/ies/${other}/close`)
      .expect(404);
    await operator.post(`/academic-periods/${id}/ies/${own}/close`).expect(200);
  });

  it('extends the deadline of an existing IES', async () => {
    const iesId = await createIes('3');
    const id = await createPeriod('2027-05');
    const body = { newDeadline: '2027-06-25', reason: 'Request' };

    await admin
      .post(`/academic-periods/${id}/ies/missing/extend-deadline`, body)
      .expect(404);
    await admin
      .post(`/academic-periods/${id}/ies/${iesId}/extend-deadline`, body)
      .expect(200);
  });
});
