import { describe, expect, it } from 'vitest';
import {
  REPORT_MAX_ATTEMPTS,
  REPORT_RETRY_BASE_DELAY_MS,
} from '../../../config/report-exports.js';
import { nextAttempt } from './retry-policy.js';

describe('nextAttempt', () => {
  it('waits twice as long on every retry', () => {
    expect(nextAttempt(1, false)).toEqual({
      retry: true,
      delayMs: REPORT_RETRY_BASE_DELAY_MS,
    });
    expect(nextAttempt(2, false)).toEqual({
      retry: true,
      delayMs: REPORT_RETRY_BASE_DELAY_MS * 2,
    });
  });

  it('gives up when the attempts are used', () => {
    expect(nextAttempt(REPORT_MAX_ATTEMPTS, false)).toEqual({ retry: false });
  });

  it('never retries a permanent failure', () => {
    expect(nextAttempt(1, true)).toEqual({ retry: false });
  });
});
