import type { AuthUser } from '../decorators/auth-user.js';
import { Role } from '../enums/index.js';

/**
 * Decision D-4: wellbeing and life-project values, and the free-text
 * observations of a student, are restricted data. The supervisor reviews risk
 * levels and scores, never the values or the notes behind them.
 */
export function canViewWellbeingDetail(user: Pick<AuthUser, 'role'>): boolean {
  return user.role !== Role.SUPERVISOR;
}
