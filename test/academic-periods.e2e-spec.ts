import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { type App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';

describe('AcademicPeriods Controller (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('should support full period lifecycle (create -> open -> extend -> close -> reopen)', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/periodos')
      .send({
        codigo: '2027-01',
        fechaInicio: '2027-01-15T00:00:00.000Z',
        fechaFin: '2027-06-30T23:59:59.000Z',
        fechaCierre: '2027-06-20T23:59:59.000Z',
        ventanasCargaCortes: [
          {
            nombre: 'Corte 1',
            corteOrden: 1,
            fechaInicio: '2027-02-15T00:00:00.000Z',
            fechaFin: '2027-03-10T23:59:59.000Z',
          },
        ],
      })
      .expect(201);

    const periodId = (createRes.body as { id: string }).id;
    expect((createRes.body as { estado: string }).estado).toBe('PROGRAMADO');

    await request(app.getHttpServer())
      .post('/api/periodos')
      .send({
        codigo: '2027-01',
        fechaInicio: '2027-01-15T00:00:00.000Z',
        fechaFin: '2027-06-30T23:59:59.000Z',
        fechaCierre: '2027-06-20T23:59:59.000Z',
      })
      .expect(409);

    const openRes = await request(app.getHttpServer())
      .post(`/api/periodos/${periodId}/abrir`)
      .expect(200);
    expect((openRes.body as { estado: string }).estado).toBe('ABIERTO');

    const extendRes = await request(app.getHttpServer())
      .post(`/api/periodos/${periodId}/ies/ies-123/ampliar-plazo`)
      .send({
        nuevaFechaLimite: '2027-07-05T23:59:59.000Z',
        motivo: 'Contingencia técnica',
      })
      .expect(200);
    expect((extendRes.body as { iesId: string }).iesId).toBe('ies-123');

    const closeIesRes = await request(app.getHttpServer())
      .post(`/api/periodos/${periodId}/ies/ies-123/cerrar`)
      .send({ motivo: 'Cierre puntual IES' })
      .expect(200);
    expect((closeIesRes.body as { cerrado: boolean }).cerrado).toBe(true);

    const closeRes = await request(app.getHttpServer())
      .post(`/api/periodos/${periodId}/cerrar`)
      .send({ motivo: 'Cierre global' })
      .expect(200);
    expect((closeRes.body as { estado: string }).estado).toBe('CERRADO');

    await request(app.getHttpServer())
      .patch(`/api/periodos/${periodId}`)
      .send({ fechaCierre: '2027-06-25T23:59:59.000Z' })
      .expect(409);

    await request(app.getHttpServer())
      .post(`/api/periodos/${periodId}/reabrir`)
      .send({ motivo: '' })
      .expect(400);

    const reopenRes = await request(app.getHttpServer())
      .post(`/api/periodos/${periodId}/reabrir`)
      .send({ motivo: 'Reapertura autorizada' })
      .expect(200);
    expect((reopenRes.body as { estado: string }).estado).toBe('ABIERTO');
  });
});
