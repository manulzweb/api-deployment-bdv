import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Rol } from '../src/auth/index.js';
import { IesModule } from '../src/ies/ies.module.js';
import { TestApi, type ApiSession } from './support/test-api.js';

describe('IES (e2e)', () => {
  let api: TestApi;
  let admin: ApiSession;

  const createIes = async (nombre: string, nit: string): Promise<string> => {
    const response = await admin.post('/ies', { nombre, nit }).expect(201);
    return (response.body as { id: string }).id;
  };

  beforeAll(async () => {
    api = await TestApi.start([IesModule]);
    admin = await api.signInAs(Rol.ADMIN);
  });

  afterAll(() => api?.close());

  it('rejects requests without a token', async () => {
    await api.anonymous().get('/ies').expect(401);
    await api.anonymous().post('/ies', { nombre: 'X', nit: '1' }).expect(401);
  });

  it('supports the lifecycle for an administrator', async () => {
    const id = await createIes('Universidad de Prueba', '890123456-0');

    await admin
      .post('/ies', { nombre: 'Duplicada', nit: '890123456-0' })
      .expect(409);
    await admin.get(`/ies/${id}`).expect(200);
    await admin.patch(`/ies/${id}`, { estado: 'ACTIVA' }).expect(409);

    const updated = await admin
      .patch(`/ies/${id}`, { nombre: 'Universidad Actualizada' })
      .expect(200);
    expect(updated.body).toMatchObject({ nombre: 'Universidad Actualizada' });
  });

  it('answers 400 for invalid data', async () => {
    await admin.post('/ies', { nombre: ' ', nit: '1' }).expect(400);
    await admin.get('/ies?estado=OTRO').expect(400);
  });

  it('limits an operator to reading their own IES', async () => {
    const own = await createIes('Propia', '900111222-1');
    const other = await createIes('Ajena', '900333444-2');
    const operator = await api.signInAs(Rol.OPERADOR, own);

    const list = await operator.get('/ies').expect(200);
    expect(list.body).toMatchObject([{ id: own }]);
    await operator.get(`/ies/${own}`).expect(200);
    await operator.get(`/ies/${other}`).expect(404);
    await operator.post('/ies', { nombre: 'Otra', nit: '9' }).expect(403);
    await operator.patch(`/ies/${own}`, { nombre: 'Hack' }).expect(403);
  });
});
