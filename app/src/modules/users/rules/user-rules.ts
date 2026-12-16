import { BadRequestException, ConflictException } from '@nestjs/common';
import { Role } from '../../../common/enums/index.js';

/**
 * A role and its scope must agree: an operator belongs to exactly one IES and
 * the Secretariat roles belong to none.
 */
export function assertCoherentScope(
  role: Role,
  iesId: string | null | undefined,
): void {
  if (role === Role.IES_OPERATOR && !iesId) {
    throw new BadRequestException('An IES operator requires an iesId.');
  }
  if (role !== Role.IES_OPERATOR && iesId) {
    throw new BadRequestException(
      `The role ${role} cannot be linked to an IES.`,
    );
  }
}

/** Nobody changes their own role or access: another administrator must. */
export function assertNotSelf(actorId: string, targetId: string): void {
  if (actorId === targetId) {
    throw new ConflictException(
      'You cannot change your own role or deactivate your own account.',
    );
  }
}

/** The platform must keep at least one active administrator. */
export function assertAnotherActiveAdmin(otherActiveAdmins: number): void {
  if (otherActiveAdmins < 1) {
    throw new ConflictException(
      'The last active administrator cannot lose access.',
    );
  }
}
