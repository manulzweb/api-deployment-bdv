import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { memoryAdapter } from 'better-auth/adapters/memory';
import request from 'supertest';
import { AuthModule } from '../auth.module.js';
import type { AuthConfig } from '../config/auth.config.js';
import { crearBetterAuth } from '../config/better-auth.config.js';
import { Rol } from '../constants/roles.constant.js';
import { montarBetterAuth } from '../setup/montar-better-auth.js';

const BASE = 'http://localhost:3002';
const config: AuthConfig = {
  baseURL: BASE,
  secret: 'clave-de-pruebas-con-mas-de-32-caracteres!!',
  databaseUrl: 'no-se-usa',
  trustedOrigins: [BASE],
  jwtIssuer: BASE,
  jwtAudience: BASE,
};
const CREDENCIALES = { email: 'op@ies-a.edu.co', password: 'ClaveSegura123' };

describe('AuthController: /auth/login, /auth/refresh, /auth/me, /auth/logout', () => {
  let app: INestApplication;
  const servidor = () => app.getHttpServer();

  /** Hace login por la ruta de Nest y devuelve la cookie de sesión. */
  const login = async () => {
    const res = await request(servidor())
      .post('/auth/login')
      .set('Origin', BASE)
      .send(CREDENCIALES)
      .expect(200);
    const cookies = res.headers['set-cookie'] as unknown as string[];
    return cookies[0].split(';')[0];
  };

  beforeAll(async () => {
    const auth = crearBetterAuth(
      config,
      memoryAdapter({
        user: [],
        session: [],
        account: [],
        verification: [],
        jwks: [],
        rateLimit: [],
      }),
    );
    const ctx = await auth.$context;
    const usuario = await ctx.internalAdapter.createUser(
      {
        email: CREDENCIALES.email,
        name: 'Operador A',
        role: Rol.OPERADOR,
        iesId: 'ies-a',
      },
      { method: 'admin' },
    );
    await ctx.internalAdapter.linkAccount({
      userId: usuario.id,
      providerId: 'credential',
      accountId: usuario.id,
      password: await ctx.password.hash(CREDENCIALES.password),
    });

    const moduleRef = await Test.createTestingModule({
      imports: [AuthModule.forRoot({ config, auth })],
    }).compile();
    app = moduleRef.createNestApplication({ bodyParser: false, logger: false });
    montarBetterAuth(app);
    await app.init();
  });

  afterAll(() => app.close());

  it('POST /auth/login con credenciales válidas devuelve la cookie de sesión', async () => {
    expect(await login()).toMatch(/session_token=/);
  });

  it('POST /auth/login con contraseña incorrecta responde 401', async () => {
    await request(servidor())
      .post('/auth/login')
      .set('Origin', BASE)
      .send({ ...CREDENCIALES, password: 'otra' })
      .expect(401);
  });

  describe('validación del body con Zod (loginSchema)', () => {
    const loginCon = (body: object) =>
      request(servidor()).post('/auth/login').set('Origin', BASE).send(body);

    it('email mal escrito responde 400', async () => {
      await loginCon({ ...CREDENCIALES, email: 'no-es-un-correo' }).expect(400);
    });

    it('sin contraseña responde 400', async () => {
      await loginCon({ email: CREDENCIALES.email }).expect(400);
    });

    it('contraseña de 129 caracteres responde 400 (límite de better-auth: 128)', async () => {
      await loginCon({ ...CREDENCIALES, password: 'a'.repeat(129) }).expect(
        400,
      );
    });

    it('un `role` enviado en el body se ignora: el rol sigue siendo el de la BD', async () => {
      const res = await loginCon({ ...CREDENCIALES, role: Rol.ADMIN }).expect(
        200,
      );
      const cookie = (
        res.headers['set-cookie'] as unknown as string[]
      )[0].split(';')[0];
      const token = await request(servidor())
        .post('/auth/refresh')
        .set('Cookie', cookie)
        .expect(200);
      const me = await request(servidor())
        .get('/auth/me')
        .set('Authorization', `Bearer ${token.body.token}`)
        .expect(200);
      expect(me.body.rol).toBe(Rol.OPERADOR);
    });
  });

  it('POST /auth/refresh sin sesión responde 401', async () => {
    await request(servidor()).post('/auth/refresh').expect(401);
  });

  it('login → refresh → me devuelve el usuario con el rol de la BD', async () => {
    const cookie = await login();
    const token = await request(servidor())
      .post('/auth/refresh')
      .set('Cookie', cookie)
      .expect(200);

    const me = await request(servidor())
      .get('/auth/me')
      .set('Authorization', `Bearer ${token.body.token}`)
      .expect(200);
    expect(me.body).toMatchObject({
      email: CREDENCIALES.email,
      rol: Rol.OPERADOR,
      alcance: { tipo: 'IES', iesId: 'ies-a' },
    });
  });

  it('GET /auth/me sin JWT responde 401', async () => {
    await request(servidor()).get('/auth/me').expect(401);
  });

  it('POST /auth/logout cierra la sesión: el JWT emitido deja de servir', async () => {
    const cookie = await login();
    const token = await request(servidor())
      .post('/auth/refresh')
      .set('Cookie', cookie)
      .expect(200);

    await request(servidor())
      .post('/auth/logout')
      .set('Origin', BASE)
      .set('Cookie', cookie)
      .expect(200);

    await request(servidor())
      .get('/auth/me')
      .set('Authorization', `Bearer ${token.body.token}`)
      .expect(401);
  });
});
