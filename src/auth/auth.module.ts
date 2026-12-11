import { Module, type DynamicModule } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { AuthController } from './controllers/auth.controller.js';
import { leerAuthConfig, type AuthConfig } from './config/auth.config.js';
import {
  crearBetterAuth,
  type BetterAuth,
} from './config/better-auth.config.js';
import { PasswordResetHooks } from './config/password-reset-hooks.js';
import { AUTH_CONFIG, BETTER_AUTH } from './constants/auth.tokens.js';
import { AccesoPolicy } from './policies/acceso.policy.js';
import { JwtFirmaProvider } from './providers/jwt-firma.provider.js';
import { SesionRepository } from './repositories/sesion.repository.js';
import { UsuarioRepository } from './repositories/usuario.repository.js';
import { AlcanceService } from './services/alcance.service.js';
import { UsuarioAutenticadoService } from './services/usuario-autenticado.service.js';

export interface AuthModuleOptions {
  /** Por defecto se lee del .env. */
  config?: AuthConfig;
  /** Por defecto, better-auth con Postgres. En pruebas se pasa uno en memoria. */
  auth?: BetterAuth;
  /** Los que recibió `auth`, si se pasa una instancia propia. */
  passwordResetHooks?: PasswordResetHooks;
}

/**
 * MÓDULO DE AUTENTICACIÓN Y AUTORIZACIÓN
 *
 * Una petición pasa por estas capas, en orden:
 *
 *   1-2. providers/jwt-firma       ¿La firma del JWT es válida y el token vigente?  → 401
 *   3-4. services/usuario-autenticado  ¿La sesión y el usuario siguen en la BD?      → 401
 *   5.   @Requiere()               ¿Su rol (leído de la BD) tiene el permiso?       → 403
 *   6.   AlcanceService            ¿El registro es de su IES o es suyo?              → 404
 *
 * Se importa una sola vez en AppModule: AuthModule.forRoot()
 */
@Module({})
export class AuthModule {
  static forRoot(opciones: AuthModuleOptions = {}): DynamicModule {
    const config = opciones.config ?? leerAuthConfig();
    const passwordResetHooks =
      opciones.passwordResetHooks ?? new PasswordResetHooks();
    const auth =
      opciones.auth ?? crearBetterAuth(config, undefined, passwordResetHooks);

    return {
      module: AuthModule,
      global: true, // los demás módulos pueden usar AlcanceService sin importarlo
      imports: [
        // El ORDEN importa: primero autenticación (¿quién eres?), luego autorización.
        AuthenticationModule.forRoot({}),
        AuthorizationModule.forRoot(),
      ],
      // Rutas de sesión documentadas en Swagger (/auth/login, /auth/refresh, ...).
      controllers: [AuthController],
      providers: [
        // Configuración
        { provide: AUTH_CONFIG, useValue: config },
        { provide: BETTER_AUTH, useValue: auth },
        { provide: PasswordResetHooks, useValue: passwordResetHooks },
        // Capa de datos
        SesionRepository,
        UsuarioRepository,
        // Capas de seguridad 1 a 4
        JwtFirmaProvider,
        UsuarioAutenticadoService,
        // Capas de seguridad 5 y 6
        AccesoPolicy,
        AlcanceService,
      ],
      exports: [
        AUTH_CONFIG,
        BETTER_AUTH,
        PasswordResetHooks,
        AccesoPolicy,
        AlcanceService,
      ],
    };
  }
}
