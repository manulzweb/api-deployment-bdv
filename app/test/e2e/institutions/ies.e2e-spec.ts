import { Role } from '../../../src/common/enums/index.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { IesModule } from '../../../src/modules/ies/ies.module.js';
import { TestApi, type ApiSession } from '../../helpers/test-api.js';

describe('IES (e2e)', () => {
  let api: TestApi;
  let admin: ApiSession;

  const createIes = async (name: string, taxId: string): Promise<string> => {
    const response = await admin.post('/ies', { name, taxId }).expect(201);
    const { id } = response.body as { id: string };
    // Every creation points at the new resource.
    expect(response.headers.location).toBe(`/api/v1/ies/${id}`);
    return id;
  };

  beforeAll(async () => {
    api = await TestApi.start([IesModule]);
    admin = await api.signInAs(Role.ADMIN);
  });

  afterAll(() => api?.close());

  it('rejects requests without a token', async () => {
    const failure = await api.anonymous().get('/ies').expect(401);
    expect(failure.body).toMatchObject({
      statusCode: 401,
      message: expect.anything(),
    });
    await api.anonymous().post('/ies', { name: 'X', taxId: '1' }).expect(401);
  });

  it('supports the lifecycle for an administrator', async () => {
    const id = await createIes('Test University', '890123456-0');

    await admin
      .post('/ies', { name: 'Duplicate', taxId: '890123456-0' })
      .expect(409);
    await admin.get(`/ies/${id}`).expect(200);
    await admin.patch(`/ies/${id}`, { status: 'ACTIVE' }).expect(409);

    const updated = await admin
      .patch(`/ies/${id}`, { name: 'Updated University' })
      .expect(200);
    expect(updated.body).toMatchObject({ name: 'Updated University' });
  });

  it('answers 400 for invalid data', async () => {
    const failure = await admin
      .post('/ies', { name: ' ', taxId: '1' })
      .expect(400);
    expect(failure.body).toMatchObject({
      statusCode: 400,
      message: expect.anything(),
    });
    await admin.get('/ies?status=OTRO').expect(400);
  });

  it('limits an operator to reading their own IES', async () => {
    const own = await createIes('Own', '900111222-1');
    const other = await createIes('Other', '900333444-2');
    const operator = await api.signInAs(Role.IES_OPERATOR, own);

    const list = await operator.get('/ies').expect(200);
    expect(list.body).toMatchObject({
      data: [{ id: own }],
      meta: { page: 1, total: 1 },
    });
    await operator.get(`/ies/${own}`).expect(200);
    await operator.get(`/ies/${other}`).expect(404);
    await operator.post('/ies', { name: 'Another', taxId: '9' }).expect(403);
    await operator.patch(`/ies/${own}`, { name: 'Hack' }).expect(403);
  });

  it('gives a student the name of their IES and nothing else', async () => {
    const own = await createIes('Named', '900777888-4');
    const student = await api.signInAsStudent('student-of-named', own);

    const mine = await student.get('/ies/mine').expect(200);
    expect(mine.body).toStrictEqual({ id: own, name: 'Named' });
    await student.get(`/ies/${own}`).expect(404);
    await admin.get('/ies/mine').expect(404);
    await api.anonymous().get('/ies/mine').expect(401);
  });

  it('lets only an administrator edit the grading model delegation', async () => {
    const own = await createIes('Delegating', '900555666-3');
    const operator = await api.signInAs(Role.IES_OPERATOR, own);

    const initial = await operator.get(`/ies/${own}`).expect(200);
    expect(initial.body).toMatchObject({ delegatesGradingModel: false });
    await operator
      .patch(`/ies/${own}`, { delegatesGradingModel: true })
      .expect(403);
    await admin
      .patch(`/ies/${own}`, { delegatesGradingModel: 'yes' })
      .expect(400);

    const granted = await admin
      .patch(`/ies/${own}`, { delegatesGradingModel: true })
      .expect(200);
    expect(granted.body).toMatchObject({ delegatesGradingModel: true });
    const seen = await operator.get(`/ies/${own}`).expect(200);
    expect(seen.body).toMatchObject({ delegatesGradingModel: true });

    const created = await admin
      .post('/ies', {
        name: 'Born delegating',
        taxId: '900555777-4',
        delegatesGradingModel: true,
      })
      .expect(201);
    expect(created.body).toMatchObject({ delegatesGradingModel: true });
  });
});
