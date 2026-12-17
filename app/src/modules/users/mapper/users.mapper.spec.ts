import { describe, expect, it } from 'vitest';
import { Role, UserStatus } from '../../../common/enums/index.js';
import type { User } from '../users.types.js';
import { UsersMapper } from './users.mapper.js';

describe('UsersMapper', () => {
  const user: User = {
    id: 'u1',
    email: 'a@example.com',
    name: 'A',
    role: Role.ADMIN,
    status: UserStatus.ACTIVE,
    iesId: null,
    studentId: null,
    createdAt: new Date('2026-12-14T10:00:00Z'),
    updatedAt: new Date('2026-12-14T11:00:00Z'),
  };

  it('returns ISO dates and only public fields', () => {
    const dto = UsersMapper.toResponse({
      ...user,
      password: 'secret',
    } as User);
    expect(dto).toEqual({
      ...user,
      createdAt: '2026-12-14T10:00:00.000Z',
      updatedAt: '2026-12-14T11:00:00.000Z',
    });
    expect(Object.keys(dto)).not.toContain('password');
  });

  it('maps a page', () => {
    const page = UsersMapper.toPageResponse({
      data: [user],
      meta: {
        page: 1,
        limit: 20,
        total: 1,
        totalPages: 1,
        hasNext: false,
        hasPrev: false,
      },
    });
    expect(page.data).toHaveLength(1);
    expect(page.meta.total).toBe(1);
  });
});
