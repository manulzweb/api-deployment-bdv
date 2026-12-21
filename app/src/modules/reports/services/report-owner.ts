import type { AuthUser } from '../../../common/decorators/index.js';
import type { ReportOwner } from '../reports.types.js';

/** The owner of the exports a user requests or reads. */
export function ownerOf(user: AuthUser): ReportOwner {
  return {
    id: user.id,
    role: user.role,
    iesId: user.scope.type === 'IES' ? user.scope.iesId : null,
  };
}
