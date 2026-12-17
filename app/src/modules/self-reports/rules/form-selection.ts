import { ConflictException } from '@nestjs/common';
import type { SelfReportForm } from '../self-reports.types.js';

/**
 * The student answered `formId`; if the administrator saved another version
 * meanwhile, the answers belong to other questions, so they are rejected
 * instead of being checked against the new ones.
 */
export function assertAnsweredCurrentForm(
  form: SelfReportForm,
  formId: string,
): void {
  if (form.id !== formId) {
    throw new ConflictException(
      'The self-report form changed. Load the current form and answer it again.',
    );
  }
}
