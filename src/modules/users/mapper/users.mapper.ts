import type { Page } from '../../../common/dto/page.js';
import type {
  UserPageResponseDto,
  UserResponseDto,
} from '../dto/user-response.dto.js';
import type { User } from '../users.types.js';

/** Maps accounts to response DTOs. Credentials never reach this layer. */
export const UsersMapper = {
  toResponse(user: User): UserResponseDto {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      status: user.status,
      iesId: user.iesId,
      studentId: user.studentId,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    };
  },

  toPageResponse(page: Page<User>): UserPageResponseDto {
    return {
      data: page.data.map((user) => UsersMapper.toResponse(user)),
      meta: page.meta,
    };
  },
};
