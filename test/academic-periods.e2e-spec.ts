import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AcademicPeriodsModule } from '../src/academic-periods/academic-periods.module.js';
import { Rol } from '../src/auth/index.js';
import { TestApi, type ApiSession } from './support/test-api.js';

describe('Academic periods (e2e)', () => {
  let api: TestApi;
  let admin: ApiSession;

  const periodBody = (codigo: string) => ({
    codigo,
    fechaInicio: '2027-01-15',
    fechaFin: '2027-06-30T23:59:59Z',
    fechaCierre: '2027-06-15',
  });
  const createPeriod = async (codigo: string): Promise<string> => {
    const response = await admin
      .post('/periodos', periodBody(codigo))
      .expect(201);
    return (response.body as { id: string }).id;
  };
  const createIes = async (nit: string): Promise<string> => {
    const response = await admin
      .post('/ies', { nombre: 'Universidad', nit })
      .expect(201);
    return (response.body as { id: string }).id;
  };

  beforeAll(async () => {
    api = await TestApi.start([AcademicPeriodsModule]);
    admin = await api.signInAs(Rol.ADMIN);
  });

  afterAll(() => api?.close());

  it('rejects requests without a token', async () => {
    await api.anonymous().get('/periodos').expect(401);
  });

  it('supports the lifecycle for an administrator', async () => {
    const id = await createPeriod('2027-01');

    await admin.post('/periodos', periodBody('2027-01')).expect(409);
    await admin.post(`/periodos/${id}/abrir`).expect(200);
    await admin.post(`/periodos/${id}/cerrar`).expect(200);
    await admin.post(`/periodos/${id}/reabrir`, {}).expect(400);
    const reopened = await admin
      .post(`/periodos/${id}/reabrir`, { motivo: 'Corrección' })
      .expect(200);
    expect(reopened.body).toMatchObject({ id, estado: 'ABIERTO' });
  });

  it('answers 400 for invalid data', async () => {
    await admin
      .post('/periodos', { ...periodBody('X'), fechaInicio: 'ayer' })
      .expect(400);
    await admin
      .post('/periodos', { ...periodBody('X'), fechaFin: '2026-01-01' })
      .expect(400);
    const id = await createPeriod('2027-02');
    await admin.patch(`/periodos/${id}`, { estado: 'CERRADO' }).expect(400);
  });

  it('lets an operator close the period only for their own IES', async () => {
    const own = await createIes('1');
    const other = await createIes('2');
    const id = await createPeriod('2027-03');
    await admin.post(`/periodos/${id}/abrir`).expect(200);
    const operator = await api.signInAs(Rol.OPERADOR, own);

    await operator.get(`/periodos/${id}`).expect(200);
    await operator.post('/periodos', periodBody('2027-04')).expect(403);
    await operator.post(`/periodos/${id}/cerrar`).expect(403);
    await operator.post(`/periodos/${id}/ies/${other}/cerrar`).expect(404);
    await operator.post(`/periodos/${id}/ies/${own}/cerrar`).expect(200);
  });

  it('extends the deadline of an existing IES', async () => {
    const iesId = await createIes('3');
    const id = await createPeriod('2027-05');
    const body = { nuevaFechaLimite: '2027-06-25', motivo: 'Solicitud' };

    await admin
      .post(`/periodos/${id}/ies/missing/ampliar-plazo`, body)
      .expect(404);
    await admin
      .post(`/periodos/${id}/ies/${iesId}/ampliar-plazo`, body)
      .expect(200);
  });
});
