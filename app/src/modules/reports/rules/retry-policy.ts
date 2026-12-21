import {
  REPORT_MAX_ATTEMPTS,
  REPORT_RETRY_BASE_DELAY_MS,
} from '../../../config/report-exports.js';

/** What to do with an export whose generation failed. */
export type RetryDecision = { retry: true; delayMs: number } | { retry: false };

/**
 * A failure that may pass is tried again, waiting twice as long each time,
 * until the export has used its attempts. A permanent one (the requester
 * lost access) is not.
 */
export function nextAttempt(
  attempts: number,
  permanent: boolean,
): RetryDecision {
  if (permanent || attempts >= REPORT_MAX_ATTEMPTS) return { retry: false };
  return {
    retry: true,
    delayMs: REPORT_RETRY_BASE_DELAY_MS * 2 ** Math.max(attempts - 1, 0),
  };
}
