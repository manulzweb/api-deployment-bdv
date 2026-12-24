import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { Request } from 'express';
import type { AuthUser } from '../../common/decorators/index.js';
import type { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import { paginationSchema } from '../../common/schemas/pagination.schema.js';
import { identifierSchema } from '../../common/schemas/text.schema.js';
import { normalizeIp } from '../../common/utils/client-ip.js';
import type {
  ClosedSessionsResponse,
  SessionPageResponse,
} from './dto/session-response.dto.js';
import { SessionsMapper } from './mapper/sessions.mapper.js';
import {
  closedSessionsResponseSchema,
  sessionPageResponseSchema,
} from './schemas/session-response.schema.js';
import { SessionsService } from './sessions.service.js';

/** The devices where the signed-in user has a session open. */
@ApiTags('auth')
@ApiBearerAuth()
@Controller('auth')
export class SessionsController {
  constructor(private readonly sessions: SessionsService) {}

  @Get('sessions')
  @Can.Anyone()
  @ApiOperation({
    summary: 'List the open sessions of the current user',
    description:
      'Newest first. `current` marks the session of this request. The session token is never returned.',
  })
  @ApiOkResponse({
    description: 'One page of sessions.',
    standardSchema: sessionPageResponseSchema,
  })
  async findOwn(
    @Query({ schema: paginationSchema }) pagination: PaginationQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<SessionPageResponse> {
    const page = await this.sessions.findOwn(user, pagination);
    return SessionsMapper.toPageResponse(page, user.sessionId);
  }

  @Post('sessions/:id/revoke')
  @Can.Anyone()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Close one session of the current user',
    description:
      'Its access tokens stop working at once. To leave the current session use `POST /auth/logout`, which also clears the cookie.',
  })
  @ApiNoContentResponse({ description: 'Session closed.' })
  @ApiNotFoundResponse({
    description: 'The user has no session with that id.',
  })
  revoke(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ): Promise<void> {
    return this.sessions.revoke(user, id, normalizeIp(req.ip));
  }

  @Post('logout-others')
  @Can.Anyone()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Close every other session of the current user',
    description: 'The session of this request stays open.',
  })
  @ApiOkResponse({
    description: 'How many sessions were closed.',
    standardSchema: closedSessionsResponseSchema,
  })
  async revokeOthers(
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ): Promise<ClosedSessionsResponse> {
    const closedCount = await this.sessions.revokeOthers(
      user,
      normalizeIp(req.ip),
    );
    return { closedCount };
  }
}
