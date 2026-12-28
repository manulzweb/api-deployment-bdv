import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../../../src/common/enums/index.js';
import { GradingModelsModule } from '../../../src/modules/grading-models/grading-models.module.js';
import { ClosedPeriodDao } from '../../../src/modules/grading-models/dao/closed-period.dao.js';
import { GradingModelAssignmentDao } from '../../../src/modules/grading-models/dao/grading-model-assignment.dao.js';
import { GradingModelDao } from '../../../src/modules/grading-models/dao/grading-model.dao.js';
import {
  InMemoryClosedPeriodDao,
  InMemoryGradingModelAssignmentDao,
  InMemoryGradingModelDao,
} from '../../fakes/in-memory-grading-models.js';
import { ProgramBeneficiaryDao } from '../../../src/modules/programs/dao/program-beneficiary.dao.js';
import { ProgramDao } from '../../../src/modules/programs/dao/program.dao.js';
import { ProgramsService } from '../../../src/modules/programs/programs.service.js';
import {
  FakeProgramBeneficiaryDao,
  InMemoryProgramDao,
} from '../../fakes/in-memory-programs.js';
import { TestApi, type ApiSession } from '../../helpers/test-api.js';

interface Template {
  key: string;
  body: Record<string, unknown> & { components: object[] };
}

describe('Grading models (e2e)', () => {
  let api: TestApi;
  let admin: ApiSession;
  let templates: Template[];
  const assignments = new InMemoryGradingModelAssignmentDao();
  const closedPeriods = new InMemoryClosedPeriodDao();

  const bodyOf = (key: string, code: string) => {
    const template = templates.find((item) => item.key === key);
    if (!template) throw new Error(`Template ${key} is missing.`);
    return { ...structuredClone(template.body), code };
  };
  const createIes = async (taxId: string): Promise<string> => {
    const response = await admin
      .post('/ies', { name: 'University', taxId })
      .expect(201);
    return (response.body as { id: string }).id;
  };
  const createPeriod = async (code: string): Promise<string> => {
    const response = await admin
      .post('/academic-periods', {
        code,
        startDate: '2027-01-15',
        endDate: '2027-06-10',
        gradeDeadline: '2027-06-15',
      })
      .expect(201);
    return (response.body as { id: string }).id;
  };
  /** Creates a model and returns the id of its DRAFT version. */
  const createVersion = async (key: string, code: string): Promise<string> => {
    const response = await admin
      .post('/grading-models', bodyOf(key, code))
      .expect(201);
    return (response.body as { versions: Array<{ id: string }> }).versions[0]
      .id;
  };

  beforeAll(async () => {
    api = await TestApi.start([GradingModelsModule], (builder) =>
      builder
        .overrideProvider(GradingModelDao)
        .useClass(InMemoryGradingModelDao)
        .overrideProvider(GradingModelAssignmentDao)
        .useValue(assignments)
        .overrideProvider(ClosedPeriodDao)
        .useValue(closedPeriods)
        // Programs are covered by their own tests; no program exists here.
        .overrideProvider(ProgramsService)
        .useValue({ findReference: async () => null })
        .overrideProvider(ProgramDao)
        .useClass(InMemoryProgramDao)
        .overrideProvider(ProgramBeneficiaryDao)
        .useClass(FakeProgramBeneficiaryDao),
    );
    admin = await api.signInAs(Role.ADMIN);
    const response = await admin.get('/grading-model-templates').expect(200);
    templates = (response.body as { data: Template[] }).data;
  });

  it('requires a documented decision for open records with grades', async () => {
    const versionId = await createVersion('M1', 'graded_review');
    await admin
      .post(`/grading-model-versions/${versionId}/publish`)
      .expect(200);
    const fromPeriodId = await createPeriod('2027-09');
    assignments.records = [
      { id: 'existing', previousVersion: 'prior', graded: true },
    ];
    try {
      for (const [taxId, decision, status] of [
        ['900100831', {}, 409],
        [
          '900100832',
          { gradedRecords: 'KEEP', reason: 'Keep current grades' },
          201,
        ],
        [
          '900100833',
          {
            gradedRecords: 'REQUEST_REVIEW',
            reason: 'Review before migration',
          },
          201,
        ],
      ] as const) {
        const iesId = await createIes(taxId);
        await admin
          .post(`/ies/${iesId}/grading-model-assignments`, {
            versionId,
            fromPeriodId,
            ...decision,
          })
          .expect(status);
      }
    } finally {
      assignments.records = [];
    }
  });
  afterAll(() => api?.close());

  it('rejects requests without a token', async () => {
    const failure = await api.anonymous().get('/grading-models').expect(401);
    expect(failure.body).toMatchObject({
      statusCode: 401,
      message: expect.anything(),
    });
  });

  it('offers the M1–M4 templates and the average', () => {
    expect(templates.map(({ key }) => key)).toEqual([
      'M1',
      'M2',
      'M3',
      'M4',
      'AVERAGE',
    ]);
  });

  it('takes a model from DRAFT to an IES in force, which becomes ACTIVE', async () => {
    const iesId = await createIes('900100200');
    const periodId = await createPeriod('2027-01');
    await admin.patch(`/ies/${iesId}`, { status: 'ACTIVE' }).expect(409);

    const versionId = await createVersion('M1', 'e2e_m1');
    const draft = await admin
      .get(`/grading-model-versions/${versionId}`)
      .expect(200);
    expect(draft.body).toMatchObject({
      status: 'DRAFT',
      version: 1,
      model: { code: 'E2E_M1', modelType: 'CUTOFFS' },
    });

    const published = await admin
      .post(`/grading-model-versions/${versionId}/publish`)
      .expect(200);
    expect(published.body).toMatchObject({ status: 'PUBLISHED' });
    await admin
      .patch(`/grading-model-versions/${versionId}`, bodyOf('M1', 'X'))
      .expect(400);
    const header = new Set(['code', 'name', 'modelType']);
    const content = Object.fromEntries(
      Object.entries(bodyOf('M1', 'X')).filter(([key]) => !header.has(key)),
    );
    await admin
      .patch(`/grading-model-versions/${versionId}`, content)
      .expect(409);

    const created = await admin
      .post(`/ies/${iesId}/grading-model-assignments`, {
        versionId,
        fromPeriodId: periodId,
      })
      .expect(201);
    const assignmentId = (created.body as { id: string }).id;
    expect(created.headers.location).toBe(
      `/api/v1/ies/${iesId}/grading-model-assignments/${assignmentId}`,
    );
    const ies = await admin.get(`/ies/${iesId}`).expect(200);
    expect(ies.body).toMatchObject({ status: 'ACTIVE' });
    // The IES module asks this one whether the model is in force.
    await admin.patch(`/ies/${iesId}`, { status: 'INACTIVE' }).expect(200);
    await admin.patch(`/ies/${iesId}`, { status: 'ACTIVE' }).expect(200);

    const list = await admin
      .get(`/ies/${iesId}/grading-model-assignments`)
      .expect(200);
    expect(list.body).toMatchObject({
      data: [{ id: assignmentId, versionId, toPeriodId: null }],
      meta: { page: 1, total: 1 },
    });
    await admin
      .get(`/ies/${iesId}/grading-model-assignments/${assignmentId}`)
      .expect(200);
    await admin
      .get(`/ies/${iesId}/grading-model-assignments/missing`)
      .expect(404);
  });

  it('answers 400 when the weights do not add up to 100 at publication', async () => {
    const body = bodyOf('M1', 'e2e_bad_weights');
    body.components = [
      { name: 'First', weightPct: 50 },
      { name: 'Second', weightPct: 20 },
    ];
    const response = await admin.post('/grading-models', body).expect(201);
    const id = (response.body as { versions: Array<{ id: string }> })
      .versions[0].id;

    const publish = await admin
      .post(`/grading-model-versions/${id}/publish`)
      .expect(400);
    expect(JSON.stringify(publish.body)).toContain('must add up to 100');
  });

  it('answers 400 for unknown fields and 409 for a duplicate code', async () => {
    const failure = await admin
      .post('/grading-models', { ...bodyOf('M4', 'e2e_extra'), color: 'red' })
      .expect(400);
    expect(failure.body).toMatchObject({
      statusCode: 400,
      message: expect.anything(),
    });
    await createVersion('M4', 'e2e_dup');
    await admin.post('/grading-models', bodyOf('M4', 'E2E_DUP')).expect(409);
  });

  it('answers 409 for a period that the IES already closed', async () => {
    const iesId = await createIes('900100500');
    const periodId = await createPeriod('2027-05');
    // The closure itself is read from the database (see the integration test).
    closedPeriods.close({
      id: periodId,
      code: '2027-05',
      startDate: new Date('2027-01-15T05:00:00Z'),
      iesId,
    });
    const versionId = await createVersion('M4', 'e2e_closed_period');
    await admin
      .post(`/grading-model-versions/${versionId}/publish`)
      .expect(200);

    const response = await admin
      .post(`/ies/${iesId}/grading-model-assignments`, {
        versionId,
        fromPeriodId: periodId,
      })
      .expect(409);
    expect(JSON.stringify(response.body)).toContain('2027-05');
  });

  it('keeps operators out of the catalog and out of other IES', async () => {
    const own = await createIes('900100300');
    const other = await createIes('900100400');
    const operator = await api.signInAs(Role.IES_OPERATOR, own);

    const catalog = await operator.get('/grading-models').expect(200);
    expect(catalog.body).toMatchObject({ meta: { page: 1 } });
    await operator.post('/grading-models', bodyOf('M4', 'e2e_op')).expect(403);
    await operator.get(`/ies/${own}/grading-model-assignments`).expect(200);
    await operator.get(`/ies/${other}/grading-model-assignments`).expect(404);
    await operator
      .post(`/ies/${own}/grading-model-assignments`, {
        versionId: 'any',
        fromPeriodId: 'any',
      })
      .expect(403);
    await operator
      .patch(`/ies/${own}`, { delegatesGradingModel: true })
      .expect(403);
    const delegation = await admin
      .patch(`/ies/${own}`, { delegatesGradingModel: true })
      .expect(200);
    expect(delegation.body).toMatchObject({ delegatesGradingModel: true });
    const versionId = await createVersion('M1', 'e2e_delegated');
    const fromPeriodId = await createPeriod('2027-08');
    await admin
      .post(`/grading-model-versions/${versionId}/publish`)
      .expect(200);
    await operator
      .post(`/ies/${own}/grading-model-assignments`, {
        versionId,
        fromPeriodId,
      })
      .expect(201);
    await admin
      .patch(`/ies/${own}`, { delegatesGradingModel: false })
      .expect(200);
    await operator
      .post(`/ies/${own}/grading-model-assignments`, {
        versionId,
        fromPeriodId,
      })
      .expect(403);
  });

  it('creates an independent revision once and retains the published source', async () => {
    const sourceVersionId = await createVersion('M1', 'revision_m1');
    const body = { sourceVersionId, reason: 'Revise the next term' };
    const route = '/grading-model-versions';
    await admin.post(route, body).expect(409);
    await admin.post(`${route}/${sourceVersionId}/publish`).expect(200);
    const operator = await api.signInAs(
      Role.IES_OPERATOR,
      await createIes('900100299'),
    );
    await operator.post(route, body).expect(403);
    const draft = await admin.post(route, body).expect(201);
    expect(draft.body).toMatchObject({
      version: 2,
      status: 'DRAFT',
      sourceVersionId,
    });
    await admin.post(route, body).expect(409);
    const original = await admin.get(`${route}/${sourceVersionId}`).expect(200);
    expect(original.body).toMatchObject({ version: 1, status: 'PUBLISHED' });
  });
});
