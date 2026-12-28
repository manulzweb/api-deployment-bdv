import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../../../src/common/enums/index.js';
import { AuditLogWriter } from '../../../src/common/ports/audit-log-writer.js';
import { TransactionRunner } from '../../../src/common/ports/transaction-runner.js';
import { ProgramBeneficiaryDao } from '../../../src/modules/programs/dao/program-beneficiary.dao.js';
import { ProgramDao } from '../../../src/modules/programs/dao/program.dao.js';
import { ProgramsModule } from '../../../src/modules/programs/programs.module.js';
import {
  FakeProgramBeneficiaryDao,
  InMemoryProgramDao,
} from '../../fakes/in-memory-programs.js';
import {
  FakeTransactionRunner,
  RecordingAuditLogWriter,
} from '../../fakes/recording-ports.js';
import { TestApi, type ApiSession } from '../../helpers/test-api.js';

const OWN_IES = { id: 'ies-own', name: 'Universidad del Norte' };
const OTHER_IES = { id: 'ies-other', name: 'Universidad del Atlántico' };

describe('Programs (e2e)', () => {
  const programs = new InMemoryProgramDao();
  const audit = new RecordingAuditLogWriter();
  let api: TestApi;
  let admin: ApiSession;

  const createProgram = async (name: string, iesId = OWN_IES.id) => {
    const response = await admin
      .post('/programs', {
        iesId,
        name,
        durationSemesters: 10,
        schedule: 'DAY',
      })
      .expect(201);
    return (response.body as { id: string }).id;
  };

  beforeAll(async () => {
    programs.addIes(OWN_IES);
    programs.addIes(OTHER_IES);
    // The providers of a dynamic module replace those of ProgramsModule, so
    // the routes run without Postgres.
    api = await TestApi.start([
      {
        module: ProgramsModule,
        providers: [
          { provide: ProgramDao, useValue: programs },
          {
            provide: ProgramBeneficiaryDao,
            useValue: new FakeProgramBeneficiaryDao(),
          },
          { provide: TransactionRunner, useValue: new FakeTransactionRunner() },
          { provide: AuditLogWriter, useValue: audit },
        ],
      },
    ]);
    admin = await api.signInAs(Role.ADMIN);
  });

  afterAll(() => api?.close());

  it('rejects requests without a token', async () => {
    const failure = await api.anonymous().get('/programs').expect(401);
    expect(failure.body).toMatchObject({
      statusCode: 401,
      message: expect.anything(),
    });
    await api.anonymous().get('/program-stats').expect(401);
  });

  it('supports the lifecycle for an administrator', async () => {
    const id = await createProgram('Ingeniería de Sistemas');

    await admin
      .post('/programs', {
        iesId: OWN_IES.id,
        name: 'ingeniería de sistemas',
        durationSemesters: 8,
        schedule: 'DAY',
      })
      .expect(409);
    const detail = await admin.get(`/programs/${id}`).expect(200);
    expect(detail.body).toMatchObject({
      ies: OWN_IES,
      active: true,
      beneficiaryCount: 0,
    });

    await admin
      .patch(`/programs/${id}`, { durationSemesters: 9, reason: 'Reform' })
      .expect(200);
    const status = await admin
      .patch(`/programs/${id}/status`, { active: false })
      .expect(200);
    expect(status.body).toMatchObject({ active: false, durationSemesters: 9 });
    await admin.patch(`/programs/${id}/status`, { active: false }).expect(409);
    expect(audit.records.map(({ action }) => action)).toEqual([
      'CREATE',
      'UPDATE',
      'STATUS_CHANGE',
    ]);
  });

  it('answers the totals on /program-stats', async () => {
    const response = await admin.get('/program-stats').expect(200);

    expect(response.body).toMatchObject({
      total: expect.any(Number),
      linkedBeneficiaries: 0,
    });
  });

  it('answers 400 for invalid data and 404 for an unknown IES', async () => {
    const failure = await admin
      .post('/programs', { iesId: OWN_IES.id, name: 'X', schedule: 'DAY' })
      .expect(400);
    expect(failure.body).toMatchObject({
      statusCode: 400,
      message: expect.anything(),
    });
    await admin.get('/programs?active=maybe').expect(400);
    await admin
      .post('/programs', {
        iesId: 'ies-missing',
        name: 'X',
        durationSemesters: 2,
        schedule: 'DAY',
      })
      .expect(404);
  });

  it('limits an operator to reading the programs of its IES', async () => {
    const own = await createProgram('Derecho');
    const other = await createProgram('Medicina', OTHER_IES.id);
    const operator = await api.signInAs(Role.IES_OPERATOR, OWN_IES.id);

    const list = await operator.get('/programs').expect(200);
    const iesIds = (list.body as { data: Array<{ iesId: string }> }).data.map(
      ({ iesId }) => iesId,
    );
    expect(new Set(iesIds)).toEqual(new Set([OWN_IES.id]));
    await operator.get(`/programs/${own}`).expect(200);
    await operator.get(`/programs/${other}`).expect(404);
    await operator
      .post('/programs', {
        iesId: OWN_IES.id,
        name: 'Hack',
        durationSemesters: 2,
        schedule: 'DAY',
      })
      .expect(403);
    await operator
      .patch(`/programs/${own}/status`, { active: false })
      .expect(403);
  });
});
