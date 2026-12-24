import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
// CAPTCHA: import { ApiCaptcha } from '../../common/decorators/api-captcha.decorator.js';
import { normalizeIp } from '../../common/utils/client-ip.js';
import { Public } from '../../common/decorators/index.js';
import { Throttle } from '@nestjs/throttler';
import {
  CAPTCHA_HEADER,
  CaptchaVerifier,
} from '../auth/services/captcha-verifier.service.js';
import type { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import type { RecoveryResponse } from './dto/recovery-response.dto.js';
import type { ResetPasswordDto } from './dto/reset-password.dto.js';
import { PasswordRecoveryService } from './password-recovery.service.js';
import { forgotPasswordSchema } from './schemas/forgot-password.schema.js';
import { recoveryResponseSchema } from './schemas/recovery-response.schema.js';
import { resetPasswordSchema } from './schemas/reset-password.schema.js';
import { RESET_LINK_TTL_MINUTES } from '../../config/password-reset.js';

/**
 * Password recovery (HU-24) on top of the Better Auth instance of HU-23, whose
 * native routes `/api/auth/request-password-reset` and
 * `/api/auth/reset-password` remain available.
 */
@ApiTags('auth')
@ApiBadRequestResponse({ description: 'Invalid input data.' })
@Controller('auth')
export class PasswordRecoveryController {
  constructor(
    private readonly passwordRecovery: PasswordRecoveryService,
    private readonly captcha: CaptchaVerifier,
  ) {}

  @Post('forgot-password')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Request a password recovery link',
    description: `Emails a single-use link that expires in ${RESET_LINK_TTL_MINUTES} minutes. The answer does not reveal whether the email is registered.`,
  })
  // CAPTCHA: @ApiCaptcha()
  @ApiOkResponse({
    description: 'Generic answer.',
    standardSchema: recoveryResponseSchema,
  })
  async forgotPassword(
    @Body({ schema: forgotPasswordSchema }) { email }: ForgotPasswordDto,
    @Req() req: Request,
  ): Promise<RecoveryResponse> {
    await this.captcha.assertSolved('/request-password-reset', {
      answer: req.get(CAPTCHA_HEADER),
      ip: normalizeIp(req.ip),
    });
    return this.passwordRecovery.requestPasswordReset(email);
  }

  @Post('reset-password')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Reset the password with the emailed token',
    description:
      'Validates the link token, changes the password and records it in the audit log.',
  })
  @ApiOkResponse({
    description: 'Password updated.',
    standardSchema: recoveryResponseSchema,
  })
  resetPassword(
    @Body({ schema: resetPasswordSchema }) dto: ResetPasswordDto,
  ): Promise<RecoveryResponse> {
    return this.passwordRecovery.resetPassword(dto);
  }
}
