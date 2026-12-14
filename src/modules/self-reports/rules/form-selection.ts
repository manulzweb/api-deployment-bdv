import { ConflictException } from '@nestjs/common';
import type { SelfReportForm } from '../self-reports.types.js';

/**
 * The form version students answer now. No selection policy exists yet, so
 * only a single active version is accepted: none or several answer 409
 * instead of guessing one.
 */
export function selectApplicableForm(
  activeForms: SelfReportForm[],
): SelfReportForm {
  const [form, ...others] = activeForms;
  if (!form) {
    throw new ConflictException('No self-report form is active.');
  }
  if (others.length > 0) {
    throw new ConflictException(
      'More than one self-report form is active; the administrator must keep only one.',
    );
  }
  return form;
}

/**
 * The student answered `formId`; if the active version changed meanwhile the
 * answers belong to other questions, so they are not scored with the new ones.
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
