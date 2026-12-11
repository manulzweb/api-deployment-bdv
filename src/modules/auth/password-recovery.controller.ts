import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '@nestjs/authentication';
import { PasswordRecoveryService } from './password-recovery.service.js';
import { ForgotPasswordDto, ResetPasswordDto } from './dto/recovery.dto.js';

/**
 * Password recovery endpoints (HU-24), documented in Swagger.
 *
 * They delegate to Better Auth (HU-23), so the native routes
 * `/api/auth/request-password-reset` and `/api/auth/reset-password` remain
 * available to anyone consuming them directly.
 */
@ApiTags('auth')
@Controller('auth')
export class PasswordRecoveryController {
  constructor(
    private readonly passwordRecoveryService: PasswordRecoveryService,
  ) {}

  @Post('forgot-password')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @ApiOperation({
    summary: 'Solicita un enlace de recuperación de contraseña',
    description:
      'Envía por correo un enlace de un solo uso que vence en 15 minutos. La respuesta es genérica.',
  })
  @ApiOkResponse({
    description:
      'Respuesta genérica: no revela si el correo está registrado o no.',
  })
  @ApiBadRequestResponse({ description: 'Correo con formato inválido.' })
  async forgotPassword(
    @Body() dto: ForgotPasswordDto,
  ): Promise<{ message: string }> {
    return this.passwordRecoveryService.requestPasswordReset(dto.email);
  }

  @Post('reset-password')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({
    summary: 'Restablece la contraseña con el token del correo',
    description:
      'Valida el token del enlace, cambia la contraseña y registra el evento en la auditoría.',
  })
  @ApiOkResponse({ description: 'Contraseña actualizada correctamente.' })
  @ApiBadRequestResponse({
    description:
      'Token inválido, expirado o ya usado; o contraseña que no cumple la política.',
  })
  async resetPassword(
    @Body() dto: ResetPasswordDto,
  ): Promise<{ message: string }> {
    return this.passwordRecoveryService.resetPassword(
      dto.token,
      dto.newPassword,
    );
  }
}
