import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { jwt } from 'better-auth/plugins';
import pg from 'pg';
import { Rol } from '../constants/roles.constant.js';
import type { AuthConfig } from './auth.config.js';

/**
 * CONFIGURACIÓN DE BETTER-AUTH
 *
 * better-auth se encarga de:
 *   - el login (POST /api/auth/sign-in/email) y el logout,
 *   - guardar las sesiones en la BD,
 *   - emitir el JWT firmado (GET /api/auth/token) y publicar su llave pública
 *     (GET /api/auth/jwks).
 *
 * NO decide quién puede hacer qué: eso lo hacen el provider y la política del módulo.
 *
 * @param database  Opcional. En las pruebas se pasa una BD en memoria.
 */
export function crearBetterAuth(
  config: AuthConfig,
  database?: BetterAuthOptions['database'],
) {
  return betterAuth({
    baseURL: config.baseURL,
    basePath: '/api/auth',
    secret: config.secret,
    database: database ?? new pg.Pool({ connectionString: config.databaseUrl }),
    trustedOrigins: config.trustedOrigins,

    emailAndPassword: {
      enabled: true,
      // Nadie se registra solo: así nadie puede crearse una cuenta con el rol que quiera.
      disableSignUp: true,
    },

    session: {
      // Sin caché: cada validación consulta la BD, así un logout corta el acceso al instante.
      cookieCache: { enabled: false },
    },

    user: {
      additionalFields: {
        // `input: false` = ningún endpoint público puede escribir estos campos.
        // Así nadie puede cambiarse el rol desde el navegador.
        role: {
          type: 'string',
          required: true,
          defaultValue: Rol.ESTUDIANTE,
          input: false,
        },
        iesId: { type: 'string', required: false, input: false },
        estudianteId: { type: 'string', required: false, input: false },
      },
    },

    plugins: [
      jwt({
        // Firma con Ed25519 (EdDSA): llave privada en la BD, pública en /api/auth/jwks.
        jwks: { keyPairConfig: { alg: 'EdDSA', crv: 'Ed25519' } },
        jwt: {
          issuer: config.jwtIssuer,
          audience: config.jwtAudience,
          expirationTime: '10m',
          // El token SOLO lleva el id de la sesión (y `sub` = id del usuario).
          // A propósito NO lleva el rol: el rol siempre se lee de la BD.
          definePayload: ({ session }) => ({ sid: session.id }),
        },
      }),
    ],
  });
}

/** Tipo de la instancia de better-auth, para inyectarla con @Inject(BETTER_AUTH). */
export type BetterAuth = ReturnType<typeof crearBetterAuth>;
