import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { doubleCsrf } from 'csrf-csrf';
import type { NextFunction, Request, Response } from 'express';

const INVALID_CSRF_TOKEN = 'INVALID_CSRF_TOKEN';
const INVALID_CSRF_MESSAGE = 'Invalid or missing CSRF token';
const CSRF_TOKEN_PATH = '/api/v1/csrf-token';

export interface CsrfSettings {
  /** Requires secure cookies and uses the `__Host-` prefix. */
  production: boolean;
  /** Secret used to sign the CSRF tokens. */
  secret: string;
  /** Requests that need no token. */
  skip: (req: Request) => boolean;
}

/**
 * Protects requests with double-submit CSRF tokens (csrf-csrf).
 *
 * Each browser gets a random identifier in a signed, httpOnly cookie. The CSRF
 * token is an HMAC tied to that identifier, so a token from another browser is
 * rejected.
 */
export function configureCsrf(
  app: NestExpressApplication,
  settings: CsrfSettings,
): void {
  const clientIdCookie = settings.production
    ? '__Host-csrf_client'
    : 'csrf_client';
  const { doubleCsrfProtection, generateCsrfToken } = doubleCsrf({
    getSecret: () => settings.secret,
    getSessionIdentifier: (req) => readClientId(req, clientIdCookie),
    cookieName: settings.production ? '__Host-csrf_token' : 'csrf_token',
    cookieOptions: cookieOptions(settings.production),
    getCsrfTokenFromRequest: (req) => req.get('X-CSRF-Token'),
    errorConfig: {
      statusCode: 403,
      code: INVALID_CSRF_TOKEN,
      message: INVALID_CSRF_MESSAGE,
    },
    skipCsrfProtection: settings.skip,
  });

  app.use(assignClientId(clientIdCookie, settings.production));
  app.use(doubleCsrfProtection);
  app.use(serveCsrfToken(generateCsrfToken));
  app.use(sendCsrfError);
}

function cookieOptions(production: boolean) {
  return {
    httpOnly: true,
    secure: production,
    sameSite: 'lax',
    path: '/',
  } as const;
}

function readClientId(req: Request, cookieName: string): string {
  return String((req.signedCookies as Record<string, string>)[cookieName]);
}

/** Gives every browser a stable identifier to bind its CSRF tokens to. */
function assignClientId(cookieName: string, production: boolean) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const cookies = req.signedCookies as Record<string, string | false>;
    if (cookies[cookieName]) return next();

    const clientId = randomUUID();
    res.cookie(cookieName, clientId, {
      ...cookieOptions(production),
      signed: true,
    });
    cookies[cookieName] = clientId;
    next();
  };
}

/** Issues a token tied to this browser for subsequent writes. */
function serveCsrfToken(generate: (req: Request, res: Response) => string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.method !== 'GET' || req.path !== CSRF_TOKEN_PATH) return next();

    res.setHeader('Cache-Control', 'no-store');
    res.json({ csrfToken: generate(req, res) });
  };
}

/** Answers invalid CSRF tokens with a JSON 403; other errors pass through. */
function sendCsrfError(
  error: Error & { code?: string },
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (error.code !== INVALID_CSRF_TOKEN) return next(error);

  res.status(403).json({
    statusCode: 403,
    code: INVALID_CSRF_TOKEN,
    message: INVALID_CSRF_MESSAGE,
  });
}
