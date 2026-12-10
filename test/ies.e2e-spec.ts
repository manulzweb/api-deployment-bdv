import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { type App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';

describe('IES Controller (e2e)', () => {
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

  it('should support full IES lifecycle (POST -> 409 duplicate NIT -> GET -> PATCH)', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/ies')
      .send({
        nombre: 'Universidad de Prueba',
        nit: '890123456-0',
        datosContacto: {
          correo: 'contacto@prueba.edu.co',
          telefono: '3001234567',
        },
      })
      .expect(201);

    const createdId = (createRes.body as { id: string }).id;
    expect(createdId).toBeTruthy();
    expect((createRes.body as { estado: string }).estado).toBe('BORRADOR');

    await request(app.getHttpServer())
      .post('/api/ies')
      .send({
        nombre: 'Universidad Duplicada',
        nit: '890123456-0',
      })
      .expect(409);

    const listRes = await request(app.getHttpServer())
      .get('/api/ies')
      .expect(200);
    expect(listRes.body as Array<{ id: string }>).toHaveLength(1);

    await request(app.getHttpServer()).get(`/api/ies/${createdId}`).expect(200);

    await request(app.getHttpServer())
      .patch(`/api/ies/${createdId}`)
      .send({ estado: 'ACTIVA' })
      .expect(409);

    const patchRes = await request(app.getHttpServer())
      .patch(`/api/ies/${createdId}`)
      .send({ nombre: 'Universidad Actualizada' })
      .expect(200);
    expect((patchRes.body as { nombre: string }).nombre).toBe(
      'Universidad Actualizada',
    );
  });
});
