import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiNoContentResponse,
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
import type { AuthUser } from '../../../common/decorators/auth-user.js';
import { loginSchema, type LoginInput } from '../schemas/login.schema.js';

/**
 * Session routes documented in Swagger.
 *
 * Every route delegates to better-auth (auth.api.*) and returns its response
 * as is (`asResponse: true`), keeping the status and the session cookie.
 */
@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(@Inject(BETTER_AUTH) private readonly auth: BetterAuth) {}

  @Post('login')
  @Public()
  @HttpCode(200)
  @ApiOperation({
    summary: 'Sign in with email and password',
    description: 'Checks the credentials and creates a session.',
  })
  @ApiOkResponse({
    description: 'Session created; answers with the session cookie.',
  })
  @ApiBadRequestResponse({ description: 'Invalid body (email, password).' })
  @ApiUnauthorizedResponse({ description: 'Wrong email or password.' })
  login(
    @Body({ schema: loginSchema, pipes: [StandardSchemaValidationPipe] })
    credentials: LoginInput,
    @Req() req: Request,
  ): Promise<Response> {
    return this.auth.api.signInEmail({
      body: credentials,
      headers: fromNodeHeaders(req.headers),
      asResponse: true,
    });
  }

  @Post('refresh')
  @Public()
  @HttpCode(200)
  @ApiOperation({
    summary: 'Issue a 10-minute access token (JWT) from the session cookie',
    description: 'Issues a JWT for the active session.',
  })
  @ApiOkResponse({ description: '{ "token": "<jwt>" }' })
  @ApiUnauthorizedResponse({ description: 'There is no active session.' })
  refresh(@Req() req: Request): Promise<Response> {
    return this.auth.api.getToken({
      headers: fromNodeHeaders(req.headers),
      asResponse: true,
    });
  }

  @Post('logout')
  @Public()
  @HttpCode(204)
  @ApiOperation({
    summary: 'Sign out of the current session',
    description:
      'Revokes the session of the request cookie and clears it. Answers 204 with no body.',
  })
  @ApiNoContentResponse({ description: 'Session closed.' })
  async logout(@Req() req: Request): Promise<Response> {
    const signedOut = await this.auth.api.signOut({
      headers: fromNodeHeaders(req.headers),
      asResponse: true,
    });
    if (!signedOut.ok) return signedOut;

    // Same Set-Cookie headers (they clear the session), without the body.
    return new Response(null, {
      status: HttpStatus.NO_CONTENT,
      headers: signedOut.headers,
    });
  }

  @Get('me')
  @Can.Anyone()
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Current user (role read from the database)',
    description: 'Returns the role, scope and permissions of the current user.',
  })
  @ApiOkResponse({
    description: 'The user, with its role, scope and permissions.',
  })
  @ApiUnauthorizedResponse({ description: 'Missing, invalid or expired JWT.' })
  me(@CurrentUser() user: AuthUser): AuthUser {
    return user;
  }
}
