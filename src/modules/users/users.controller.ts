import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  Auditable,
  CurrentUser,
  RequirePermission,
  type AuthUser,
} from '../../common/decorators/index.js';
import { Permission } from '../../common/enums/index.js';
import { identifierSchema } from '../../common/schemas/text.schema.js';
import type { CreateUserDto } from './dto/create-user.dto.js';
import type {
  ChangeUserStatusDto,
  UpdateUserDto,
} from './dto/update-user.dto.js';
import type { UserQueryDto } from './dto/user-query.dto.js';
import type {
  UserPageResponseDto,
  UserResponseDto,
} from './dto/user-response.dto.js';
import { UsersMapper } from './mapper/users.mapper.js';
import { createUserSchema } from './schemas/create-user.schema.js';
import { userQuerySchema } from './schemas/user-query.schema.js';
import {
  userPageResponseSchema,
  userResponseSchema,
} from './schemas/user-response.schema.js';
import {
  changeUserStatusSchema,
  updateUserSchema,
} from './schemas/update-user.schema.js';
import { UsersService } from './users.service.js';

const AUDIT_ENTITY = 'User';
const AUDIT_MODEL = 'User';

/** HU-21: account administration. Only the Admin holds `users:manage`. */
@ApiTags('Users')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Invalid input data.' })
@ApiForbiddenResponse({ description: 'Requires the ADMIN role.' })
@Controller('users')
@RequirePermission(Permission.USERS_MANAGE)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @Auditable({
    prismaModel: AUDIT_MODEL,
    entity: AUDIT_ENTITY,
    action: 'CREATE',
  })
  @ApiOperation({
    summary: 'Create a user',
    description:
      'Creates an account without a password and emails a link to choose it.',
  })
  @ApiCreatedResponse({
    description: 'User created.',
    standardSchema: userResponseSchema,
  })
  @ApiConflictResponse({ description: 'The email is already in use.' })
  async create(
    @Body({ schema: createUserSchema }) dto: CreateUserDto,
    @CurrentUser() actor: AuthUser,
  ): Promise<UserResponseDto> {
    return UsersMapper.toResponse(await this.usersService.create(dto, actor));
  }

  @Get()
  @ApiOperation({
    summary: 'List users',
    description: 'Paginated, filterable.',
  })
  @ApiOkResponse({
    description: 'Page of users.',
    standardSchema: userPageResponseSchema,
  })
  async findAll(
    @Query({ schema: userQuerySchema }) query: UserQueryDto,
  ): Promise<UserPageResponseDto> {
    return UsersMapper.toPageResponse(await this.usersService.findAll(query));
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get a user',
    description: 'Answers 404 when the user does not exist.',
  })
  @ApiOkResponse({
    description: 'User details.',
    standardSchema: userResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'User not found.' })
  async findOne(
    @Param('id', { schema: identifierSchema }) id: string,
  ): Promise<UserResponseDto> {
    return UsersMapper.toResponse(await this.usersService.findOne(id));
  }

  @Patch(':id')
  @Auditable({
    prismaModel: AUDIT_MODEL,
    entity: AUDIT_ENTITY,
    action: 'UPDATE',
    requiresReason: true,
  })
  @ApiOperation({
    summary: 'Update the name, role or IES of a user',
    description: 'Requires a reason. You cannot change your own role.',
  })
  @ApiOkResponse({
    description: 'User updated.',
    standardSchema: userResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'User not found.' })
  @ApiConflictResponse({
    description: 'Own role, last active administrator or student account.',
  })
  async update(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: updateUserSchema }) dto: UpdateUserDto,
    @CurrentUser() actor: AuthUser,
  ): Promise<UserResponseDto> {
    return UsersMapper.toResponse(
      await this.usersService.update(id, dto, actor),
    );
  }

  @Post(':id/deactivate')
  @HttpCode(200)
  @Auditable({
    prismaModel: AUDIT_MODEL,
    entity: AUDIT_ENTITY,
    action: 'STATUS_CHANGE',
    requiresReason: true,
  })
  @ApiOperation({
    summary: 'Deactivate a user',
    description: 'Blocks sign-in and closes every open session.',
  })
  @ApiOkResponse({
    description: 'User deactivated.',
    standardSchema: userResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'User not found.' })
  @ApiConflictResponse({
    description: 'Own account, last active administrator or already inactive.',
  })
  async deactivate(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: changeUserStatusSchema }) _dto: ChangeUserStatusDto,
    @CurrentUser() actor: AuthUser,
  ): Promise<UserResponseDto> {
    return UsersMapper.toResponse(
      await this.usersService.deactivate(id, actor),
    );
  }

  @Post(':id/activate')
  @HttpCode(200)
  @Auditable({
    prismaModel: AUDIT_MODEL,
    entity: AUDIT_ENTITY,
    action: 'STATUS_CHANGE',
    requiresReason: true,
  })
  @ApiOperation({
    summary: 'Reactivate a user',
    description: 'Lets the account sign in again. Requires a reason.',
  })
  @ApiOkResponse({
    description: 'User activated.',
    standardSchema: userResponseSchema,
  })
  @ApiBadRequestResponse({
    description: 'Invalid input data, or the IES of the user is inactive.',
  })
  @ApiNotFoundResponse({ description: 'User not found.' })
  @ApiConflictResponse({ description: 'The account is already active.' })
  async activate(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: changeUserStatusSchema }) _dto: ChangeUserStatusDto,
    @CurrentUser() actor: AuthUser,
  ): Promise<UserResponseDto> {
    return UsersMapper.toResponse(await this.usersService.activate(id, actor));
  }
}
