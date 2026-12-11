import type { INestApplication } from '@nestjs/common';
import { toNodeHandler } from 'better-auth/node';
import express from 'express';
import type { AuthConfig } from '../config/auth.config.js';
import type { BetterAuth } from '../config/better-auth.config.js';
import { AUTH_CONFIG, BETTER_AUTH } from '../constants/auth.tokens.js';

/**
 * Conecta better-auth a la app. Se llama en main.ts, justo después de crear la app.
 *
 * Por qué hace falta:
 * better-auth necesita leer el body "crudo" de sus rutas (/api/auth/*).
 * Por eso main.ts crea la app con { bodyParser: false }, se montan primero las rutas
 * de better-auth y después se vuelven a activar los lectores de JSON para el resto.
 */
export function montarBetterAuth(
  app: INestApplication,
  { configureCors = true } = {},
): void {
  const auth = app.get<BetterAuth>(BETTER_AUTH);
  const config = app.get<AuthConfig>(AUTH_CONFIG);
  const servidor = app.getHttpAdapter().getInstance() as express.Express;

  // CORS: solo el frontend configurado puede llamar a la API.
  if (configureCors) {
    app.enableCors({ origin: config.trustedOrigins, credentials: true });
  }

  // 1) Rutas de better-auth: login, logout, token, jwks…
  servidor.all('/api/auth/*splat', toNodeHandler(auth));

  // 2) Lectores de body para el resto de la API.
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
}
