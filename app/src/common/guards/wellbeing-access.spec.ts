import { describe, expect, it } from 'vitest';
import { Role } from '../enums/index.js';
import { canViewWellbeingDetail } from './wellbeing-access.js';

describe('canViewWellbeingDetail', () => {
  it('denies the supervisor and allows every other role', () => {
    expect(canViewWellbeingDetail({ role: Role.SUPERVISOR })).toBe(false);
    for (const role of [Role.ADMIN, Role.IES_OPERATOR, Role.STUDENT]) {
      expect(canViewWellbeingDetail({ role })).toBe(true);
    }
  });
});
