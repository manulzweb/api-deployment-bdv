import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Req,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { fromNodeHeaders } from 'better-auth/node';
import type { Request } from 'express';
import type { BetterAuth } from '../config/better-auth.config.js';
import { BETTER_AUTH } from '../constants/auth.tokens.js';
import type { Usuario } from '../interfaces/usuario.interface.js';
import { loginSchema, type LoginInput } from '../schemas/login.schema.js';

/**
 * Rutas de sesión documentadas en Swagger.
 *
 * Cada ruta delega en better-auth (auth.api.*) y devuelve su respuesta tal cual
 * (`asResponse: true`), así se conservan el status y la cookie de sesión.
 */
@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(@Inject(BETTER_AUTH) private readonly auth: BetterAuth) {}

  @Post('login')
  @Public()
  @HttpCode(200)
  @ApiOperation({
    summary: 'Inicia sesión con correo y contraseña',
    description:
      'Crea la sesión de Better Auth y la devuelve en una cookie para pedir el JWT.',
  })
  @ApiOkResponse({
    description: 'Sesión creada; responde con la cookie de sesión.',
  })
  @ApiBadRequestResponse({ description: 'Body inválido (email, password).' })
  @ApiUnauthorizedResponse({ description: 'Correo o contraseña incorrectos.' })
  login(
    @Body({ schema: loginSchema, pipes: [StandardSchemaValidationPipe] })
    datos: LoginInput,
    @Req() req: Request,
  ): Promise<Response> {
    return this.auth.api.signInEmail({
      body: datos,
      headers: fromNodeHeaders(req.headers),
      asResponse: true,
    });
  }

  @Get('token')
  @Public()
  @ApiOperation({
    summary: 'Entrega el JWT de 10 minutos para el header Authorization',
    description:
      'Usa la cookie de sesión para emitir un JWT firmado (EdDSA) que solo lleva sub y sid.',
  })
  @ApiOkResponse({ description: '{ "token": "<jwt>" }' })
  @ApiUnauthorizedResponse({ description: 'No hay una sesión activa.' })
  token(@Req() req: Request): Promise<Response> {
    return this.auth.api.getToken({
      headers: fromNodeHeaders(req.headers),
      asResponse: true,
    });
  }

  @Post('logout')
  @Public()
  @HttpCode(200)
  @ApiOperation({
    summary: 'Cierra la sesión actual',
    description:
      'Revoca la sesión en la base de datos: los JWT emitidos dejan de ser válidos.',
  })
  @ApiOkResponse({ description: 'Sesión cerrada.' })
  logout(@Req() req: Request): Promise<Response> {
    return this.auth.api.signOut({
      headers: fromNodeHeaders(req.headers),
      asResponse: true,
    });
  }

  @Get('me')
  @Can.Anyone()
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Datos del usuario autenticado (rol leído de la BD)',
    description:
      'Devuelve el usuario del JWT con el rol, el alcance y los permisos leídos de la base de datos.',
  })
  @ApiOkResponse({ description: 'El usuario, con su rol, alcance y permisos.' })
  @ApiUnauthorizedResponse({ description: 'JWT ausente, inválido o vencido.' })
  me(@CurrentUser() usuario: Usuario): Usuario {
    return usuario;
  }
}
