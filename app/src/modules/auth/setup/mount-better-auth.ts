import type { INestApplication } from '@nestjs/common';
import { toNodeHandler } from 'better-auth/node';
import express from 'express';
import {
  CLIENT_IP_HEADER,
  normalizeIp,
} from '../../../common/utils/client-ip.js';
import type { AuthConfig } from '../config/auth.config.js';
import type { BetterAuth } from '../config/better-auth.config.js';
import { AUTH_CONFIG, BETTER_AUTH } from '../constants/auth.tokens.js';

/**
 * Connects better-auth to the app. Called in main.ts right after creating it.
 *
 * better-auth reads the raw body of its routes (/api/auth/*). That is why
 * main.ts creates the app with { bodyParser: false }: the better-auth routes
 * are mounted first and the JSON parsers are enabled again for the rest.
 */
export function mountBetterAuth(
  app: INestApplication,
  { configureCors = true } = {},
): void {
  const auth = app.get<BetterAuth>(BETTER_AUTH);
  const config = app.get<AuthConfig>(AUTH_CONFIG);
  const server = app.getHttpAdapter().getInstance() as express.Express;

  // CORS: only the configured frontend may call the API.
  if (configureCors) {
    app.enableCors({ origin: config.trustedOrigins, credentials: true });
  }

  // 1) better-auth routes: login, logout, token, jwks…
  const handler = toNodeHandler(auth);
  server.all('/api/auth/*splat', (req, res) => {
    // req.ip honors the trusted proxy hops; X-Forwarded-For alone is not trusted.
    req.headers[CLIENT_IP_HEADER] = normalizeIp(req.ip);
    return handler(req, res);
  });

  // 2) Body parsers for the rest of the API.
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
}
