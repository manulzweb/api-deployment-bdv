import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  VERSION_NEUTRAL,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import type { RecoveryResponse } from './dto/recovery-response.dto.js';
import type { ResetPasswordDto } from './dto/reset-password.dto.js';
import { PasswordRecoveryService } from './password-recovery.service.js';
import { forgotPasswordSchema } from './schemas/forgot-password.schema.js';
import { recoveryResponseSchema } from './schemas/recovery-response.schema.js';
import { resetPasswordSchema } from './schemas/reset-password.schema.js';

/**
 * Password recovery (HU-24) on top of the Better Auth instance of HU-23, whose
 * native routes `/api/auth/request-password-reset` and
 * `/api/auth/reset-password` remain available.
 */
@ApiTags('auth')
@ApiBadRequestResponse({ description: 'Datos de entrada inválidos.' })
@Controller({ path: 'auth', version: VERSION_NEUTRAL })
export class PasswordRecoveryController {
  constructor(private readonly passwordRecovery: PasswordRecoveryService) {}

  @Post('forgot-password')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Solicita un enlace de recuperación de contraseña',
    description:
      'Envía por correo un enlace de un solo uso que vence en 15 minutos. La respuesta no revela si el correo está registrado.',
  })
  @ApiOkResponse({
    description: 'Respuesta genérica.',
    standardSchema: recoveryResponseSchema,
  })
  forgotPassword(
    @Body({ schema: forgotPasswordSchema }) { email }: ForgotPasswordDto,
  ): Promise<RecoveryResponse> {
    return this.passwordRecovery.requestPasswordReset(email);
  }

  @Post('reset-password')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Restablece la contraseña con el token del correo',
    description:
      'Valida el token del enlace, cambia la contraseña y lo registra en la bitácora.',
  })
  @ApiOkResponse({
    description: 'Contraseña actualizada.',
    standardSchema: recoveryResponseSchema,
  })
  resetPassword(
    @Body({ schema: resetPasswordSchema }) dto: ResetPasswordDto,
  ): Promise<RecoveryResponse> {
    return this.passwordRecovery.resetPassword(dto);
  }
}
