import { Inject, Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwksClient,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import type { AuthConfig } from '../config/auth.config.js';
import type { BetterAuth } from '../config/better-auth.config.js';
import { AUTH_CONFIG, BETTER_AUTH } from '../constants/auth.tokens.js';
import type { Usuario } from '../interfaces/usuario.interface.js';
import { UsuarioAutenticadoService } from '../services/usuario-autenticado.service.js';

/**
 * CAPAS DE SEGURIDAD 1 y 2: el header `Authorization: Bearer <jwt>`.
 *
 * Es la ÚNICA forma de autenticarse en la API. El frontend obtiene el JWT en
 * GET /api/auth/token después de hacer login.
 *
 * La verificación la hace JwtBearerProvider, la clase oficial de @nestjs/authentication.
 * Aquí solo le decimos CÓMO verificar:
 *
 *   Capa 1, firma: el token debe estar firmado con la llave Ed25519 de better-auth.
 *           La llave pública se lee de /api/auth/jwks. Se rechazan `alg: none`, HS256
 *           y cualquier token firmado con otra llave.
 *   Capa 2, validez: el token no puede estar vencido, debe ser de nuestro emisor
 *           (iss) y para nuestra API (aud), y debe traer sub y sid.
 *
 * Si la firma es válida, se llama a validate() con los datos del token.
 * De ahí SOLO usamos `sub` (usuario) y `sid` (sesión). Lo demás se ignora.
 */
@Injectable()
export class JwtFirmaProvider extends JwtBearerProvider<Usuario> {
  constructor(
    @Inject(AUTH_CONFIG) config: AuthConfig,
    @Inject(BETTER_AUTH) auth: BetterAuth,
    private readonly usuarioAutenticado: UsuarioAutenticadoService,
    registry: AuthenticationRegistry,
  ) {
    super({
      // Llaves públicas de better-auth. Se leen dentro del mismo proceso
      // (auth.handler), sin hacer una llamada HTTP a nosotros mismos.
      jwks: new JwksClient(`${config.baseURL}/api/auth/jwks`, {
        fetch: (url, opciones) =>
          auth.handler(new Request(url as string | URL, opciones)),
      }),
      algorithms: ['EdDSA'], // capa 1: solo este algoritmo
      issuer: config.jwtIssuer, // capa 2
      audience: config.jwtAudience, // capa 2
      required: ['exp', 'iat', 'sub', 'sid'], // capa 2
      clockTolerance: '5s',
    });

    // Se registra en el guard global de @nestjs/authentication.
    registry.registerProvider(this);
  }

  protected validate(datos: JwtClaims): Promise<Usuario | null> | null {
    const userId = datos.sub;
    const sesionId = (datos as { sid?: unknown }).sid;

    if (typeof userId !== 'string' || typeof sesionId !== 'string') {
      return null;
    }

    // Capas 3 y 4: sesión y usuario en la BD.
    return this.usuarioAutenticado.obtener(userId, sesionId);
  }
}
