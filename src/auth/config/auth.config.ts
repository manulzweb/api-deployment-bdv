/**
 * Configuración del módulo, leída de las variables de entorno (.env).
 * Si falta una variable obligatoria, la app no arranca: es mejor fallar al inicio
 * que tener una autenticación mal configurada en producción.
 */
export interface AuthConfig {
  /** URL pública del backend. Ej: http://localhost:3002 */
  baseURL: string;
  /** Secreto con el que se firman las cookies de sesión (32 caracteres o más). */
  secret: string;
  /** Conexión a Postgres. */
  databaseUrl: string;
  /** URLs del frontend que pueden llamar a la API (CORS). */
  trustedOrigins: string[];
  /** Quién emite los JWT (claim `iss`). Por defecto, baseURL. */
  jwtIssuer: string;
  /** Para quién son los JWT (claim `aud`). Por defecto, baseURL. */
  jwtAudience: string;
}

export function leerAuthConfig(
  env: NodeJS.ProcessEnv = process.env,
): AuthConfig {
  // Fuera de producción (CI, contenedores de prueba) se admite un valor por
  // defecto; en producción es obligatoria para no generar enlaces a localhost.
  const baseURL = (
    env.NODE_ENV === 'production' || env.BETTER_AUTH_URL
      ? obligatoria(env, 'BETTER_AUTH_URL')
      : `http://localhost:${env.PORT ?? '3000'}`
  ).replace(/\/$/, '');
  const secret = obligatoria(env, 'BETTER_AUTH_SECRET');
  const databaseUrl = obligatoria(env, 'DATABASE_URL');

  if (secret.length < 32) {
    throw new Error('BETTER_AUTH_SECRET debe tener al menos 32 caracteres');
  }

  // Si no se define TRUSTED_ORIGINS, se usa FRONTEND_URL (CORS de la HU-24).
  const origenes = env.TRUSTED_ORIGINS ?? env.FRONTEND_URL ?? '';

  return {
    baseURL,
    secret,
    databaseUrl,
    // Sin slash final: el header Origin del navegador nunca lo incluye.
    trustedOrigins: origenes
      .split(',')
      .map((origen) => origen.trim().replace(/\/$/, ''))
      .filter((origen) => origen !== ''),
    jwtIssuer: env.JWT_ISSUER ?? baseURL,
    jwtAudience: env.JWT_AUDIENCE ?? baseURL,
  };
}

function obligatoria(env: NodeJS.ProcessEnv, nombre: string): string {
  const valor = env[nombre];
  if (!valor) {
    throw new Error(`Falta la variable de entorno ${nombre}`);
  }
  return valor;
}
