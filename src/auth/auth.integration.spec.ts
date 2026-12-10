import { Controller, Get, Param, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { generateKeyPair, SignJWT } from 'jose';
import request from 'supertest';
import { AuthModule } from './auth.module.js';
import type { AuthConfig } from './config/auth.config.js';
import {
  crearBetterAuth,
  type BetterAuth,
} from './config/better-auth.config.js';
import { Permiso, Rol } from './constants/roles.constant.js';
import { Requiere } from './decorators/requiere.decorator.js';
import type { Usuario } from './interfaces/usuario.interface.js';
import { AlcanceService } from './services/alcance.service.js';
import { montarBetterAuth } from './setup/montar-better-auth.js';

const BASE = 'http://localhost:3002';
const config: AuthConfig = {
  baseURL: BASE,
  secret: 'clave-de-pruebas-con-mas-de-32-caracteres!!',
  databaseUrl: 'no-se-usa',
  trustedOrigins: [BASE],
  jwtIssuer: BASE,
  jwtAudience: BASE,
};

const ESTUDIANTES = {
  e1: { id: 'e1', iesId: 'ies-a' },
  e2: { id: 'e2', iesId: 'ies-b' },
};

/** Controlador solo para las pruebas: simula rutas reales del sistema. */
@Controller()
class PruebaController {
  constructor(private readonly alcance: AlcanceService) {}

  @Get('perfil')
  @Can.Anyone()
  perfil(@CurrentUser() usuario: Usuario) {
    return { rol: usuario.rol, alcance: usuario.alcance };
  }

  @Get('bitacora')
  @Requiere(Permiso.BITACORA_VER)
  bitacora() {
    return [];
  }

  @Get('estudiantes/:id')
  @Requiere(Permiso.ESTUDIANTES_GESTIONAR)
  async estudiante(
    @Param('id') id: 'e1' | 'e2',
    @CurrentUser() usuario: Usuario,
  ) {
    const estudiante = ESTUDIANTES[id];
    await this.alcance.asegurarEstudiante(usuario, estudiante);
    return estudiante;
  }

  @Get('sin-declarar')
  sinDeclarar() {
    return 'no debería verse';
  }
}

describe('Módulo de autenticación: firma + rol desde la BD', () => {
  let app: INestApplication;
  let auth: BetterAuth;
  let userId: string;
  let cookie: string;
  let jwt: string;

  const servidor = () => app.getHttpServer();
  const base64 = (o: object) =>
    Buffer.from(JSON.stringify(o)).toString('base64url');
  const decodificar = (parte: string) =>
    JSON.parse(Buffer.from(parte, 'base64url').toString());
  const conToken = (ruta: string, token = jwt) =>
    request(servidor()).get(ruta).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    // BD en memoria con un operador de la IES "ies-a".
    auth = crearBetterAuth(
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
        email: 'op@ies-a.edu.co',
        name: 'Operador A',
        role: Rol.OPERADOR,
        iesId: 'ies-a',
      },
      { method: 'admin' },
    );
    userId = usuario.id;
    await ctx.internalAdapter.linkAccount({
      userId,
      providerId: 'credential',
      accountId: userId,
      password: await ctx.password.hash('ClaveSegura123'),
    });

    const moduleRef = await Test.createTestingModule({
      imports: [AuthModule.forRoot({ config, auth })],
      controllers: [PruebaController],
    }).compile();
    app = moduleRef.createNestApplication({ bodyParser: false, logger: false });
    montarBetterAuth(app);
    await app.init();

    // Login real y obtención del JWT, como lo haría el frontend.
    const login = await request(servidor())
      .post('/api/auth/sign-in/email')
      .set('Origin', BASE)
      .send({ email: 'op@ies-a.edu.co', password: 'ClaveSegura123' })
      .expect(200);
    cookie = (login.headers['set-cookie'] as unknown as string[])[0].split(
      ';',
    )[0];
    const token = await request(servidor())
      .get('/api/auth/token')
      .set('Cookie', cookie)
      .expect(200);
    jwt = token.body.token;
  });

  afterAll(() => app.close());

  describe('capas 1-2: firma del JWT', () => {
    it('JWT válido → 200, con el rol leído de la BD', async () => {
      const res = await conToken('/perfil').expect(200);
      expect(res.body.rol).toBe(Rol.OPERADOR);
      expect(res.body.alcance).toEqual({ tipo: 'IES', iesId: 'ies-a' });
    });

    it('el JWT es EdDSA y solo trae sub y sid (no trae rol)', () => {
      const [header, payload] = jwt.split('.').slice(0, 2).map(decodificar);
      expect(header.alg).toBe('EdDSA');
      expect(payload.sub).toBe(userId);
      expect(typeof payload.sid).toBe('string');
      expect(payload.role).toBeUndefined();
    });

    it('sin token, aunque envíe x-role: ADMIN → 401', async () => {
      await request(servidor())
        .get('/perfil')
        .set('x-role', 'ADMIN')
        .expect(401);
    });

    it('solo la cookie, sin JWT → 401', async () => {
      await request(servidor())
        .get('/perfil')
        .set('Cookie', cookie)
        .expect(401);
    });

    it('firmado con otra llave y role=ADMIN → 401', async () => {
      const otraLlave = await generateKeyPair('EdDSA', { crv: 'Ed25519' });
      const kid = decodificar(jwt.split('.')[0]).kid;
      const falso = await new SignJWT({ sub: userId, sid: 'x', role: 'ADMIN' })
        .setProtectedHeader({ alg: 'EdDSA', kid })
        .setIssuer(BASE)
        .setAudience(BASE)
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(otraLlave.privateKey);
      await conToken('/perfil', falso).expect(401);
    });

    it('payload modificado conservando la firma original → 401', async () => {
      const [h, p, firma] = jwt.split('.');
      const modificado = base64({ ...decodificar(p), role: 'ADMIN' });
      await conToken('/perfil', `${h}.${modificado}.${firma}`).expect(401);
    });

    it('alg none (sin firma) → 401', async () => {
      const sinFirma = `${base64({ alg: 'none' })}.${jwt.split('.')[1]}.`;
      await conToken('/perfil', sinFirma).expect(401);
    });

    it('HS256 con la llave pública como secreto → 401', async () => {
      const jwks = await (
        await auth.handler(new Request(`${BASE}/api/auth/jwks`))
      ).json();
      const secreto = new TextEncoder().encode(JSON.stringify(jwks.keys[0]));
      const falso = await new SignJWT({ sub: userId, sid: 'x' })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuer(BASE)
        .setAudience(BASE)
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(secreto);
      await conToken('/perfil', falso).expect(401);
    });
  });

  describe('capas 5-6: permisos y alcance', () => {
    it('operador sin permiso BITACORA_VER → 403', async () => {
      await conToken('/bitacora').expect(403);
    });

    it('ruta sin @Requiere ni @Can → 403 (denegado por defecto)', async () => {
      await conToken('/sin-declarar').expect(403);
    });

    it('estudiante de su IES → 200; de otra IES → 404', async () => {
      await conToken('/estudiantes/e1').expect(200);
      await conToken('/estudiantes/e2').expect(404);
    });

    it('nadie se cambia el rol por /api/auth/update-user → 400', async () => {
      await request(servidor())
        .post('/api/auth/update-user')
        .set('Origin', BASE)
        .set('Cookie', cookie)
        .send({ role: 'ADMIN', iesId: 'ies-b' })
        .expect(400);
      const res = await conToken('/perfil').expect(200);
      expect(res.body.rol).toBe(Rol.OPERADOR);
    });
  });

  describe('capas 3-4: el rol y la sesión se leen de la BD en cada petición', () => {
    it('si el rol cambia en la BD, aplica de inmediato con el mismo JWT', async () => {
      const ctx = await auth.$context;
      await ctx.internalAdapter.updateUser(userId, { role: Rol.ADMIN });
      await conToken('/bitacora').expect(200);
      await ctx.internalAdapter.updateUser(userId, { role: Rol.OPERADOR });
      await conToken('/bitacora').expect(403);
    });

    it('rol desconocido en la BD → 401', async () => {
      const ctx = await auth.$context;
      await ctx.internalAdapter.updateUser(userId, { role: 'SUPERUSUARIO' });
      await conToken('/perfil').expect(401);
      await ctx.internalAdapter.updateUser(userId, { role: Rol.OPERADOR });
    });

    it('después del logout, el JWT deja de servir aunque no haya vencido', async () => {
      await request(servidor())
        .post('/api/auth/sign-out')
        .set('Origin', BASE)
        .set('Cookie', cookie)
        .expect(200);
      await conToken('/perfil').expect(401);
    });
  });
});
