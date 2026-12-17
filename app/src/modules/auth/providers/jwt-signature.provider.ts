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
import type { AuthUser } from '../../../common/decorators/auth-user.js';
import { AuthenticatedUserService } from '../services/authenticated-user.service.js';

/**
 * SECURITY LAYERS 1 and 2: the `Authorization: Bearer <jwt>` header.
 *
 * It is the ONLY way to authenticate against the API. The frontend gets the
 * JWT from POST /auth/refresh after logging in.
 *
 * JwtBearerProvider (from @nestjs/authentication) verifies it; here we only
 * say HOW:
 *
 *   Layer 1, signature: signed with the better-auth Ed25519 key, read from
 *            /api/auth/jwks. `alg: none`, HS256 and any other key are rejected.
 *   Layer 2, validity: not expired, our issuer (iss) and audience (aud), and
 *            it carries sub and sid.
 *
 * With a valid signature, validate() receives the claims. Only `sub` (user)
 * and `sid` (session) are used; everything else is ignored.
 */
@Injectable()
export class JwtSignatureProvider extends JwtBearerProvider<AuthUser> {
  constructor(
    @Inject(AUTH_CONFIG) config: AuthConfig,
    @Inject(BETTER_AUTH) auth: BetterAuth,
    private readonly authenticatedUsers: AuthenticatedUserService,
    registry: AuthenticationRegistry,
  ) {
    super({
      // better-auth public keys, read in-process (auth.handler) without an
      // HTTP call to ourselves.
      jwks: new JwksClient(`${config.baseURL}/api/auth/jwks`, {
        fetch: (url, init) =>
          auth.handler(new Request(url as string | URL, init)),
      }),
      algorithms: ['EdDSA'], // layer 1: this algorithm only
      issuer: config.jwtIssuer, // layer 2
      audience: config.jwtAudience, // layer 2
      required: ['exp', 'iat', 'sub', 'sid'], // layer 2
      clockTolerance: '5s',
    });

    // Registered in the global guard of @nestjs/authentication.
    registry.registerProvider(this);
  }

  protected validate(claims: JwtClaims): Promise<AuthUser | null> | null {
    const userId = claims.sub;
    const sessionId = (claims as { sid?: unknown }).sid;

    if (typeof userId !== 'string' || typeof sessionId !== 'string') {
      return null;
    }

    // Layers 3 and 4: session and user in the database.
    return this.authenticatedUsers.find(userId, sessionId);
  }
}
