import {
  REPORT_MAX_ATTEMPTS,
  REPORT_RETRY_BASE_DELAY_MS,
} from './report-exports.js';

const SECOND = 1_000;
const MINUTE = 60 * SECOND;

export enum JobName {
  ALERT_NOTICES = 'alert-notices',
  ALERT_DETECTION = 'alert-detection',
  RISK_DISPATCH = 'risk-dispatch',
  RISK_EVALUATION = 'risk-evaluation',
  REPORT_GENERATION = 'report-generation',
  REPORT_MAINTENANCE = 'report-maintenance',
  TRACKING_GENERATION = 'tracking-generation',
}

/** Reports have their own queue: one may take minutes and must not hold the rest. */
export enum QueueName {
  BACKGROUND = 'background',
  REPORTS = 'reports',
}

/** Jobs each queue runs at once. A report holds its whole workbook in memory. */
export const QUEUE_CONCURRENCY: Record<QueueName, number> = {
  [QueueName.BACKGROUND]: 2,
  [QueueName.REPORTS]: 1,
};

/** Attempts of a risk evaluation before it is parked until it is queued again. */
export const RISK_MAX_ATTEMPTS = 5;

interface JobPolicy {
  queue: QueueName;
  /** The lowest number runs first among the waiting jobs of the queue. */
  priority: number;
  attempts: number;
  /** Wait before the first retry; it doubles on every later one. */
  backoffMs: number;
}

export const JOB_POLICIES: Record<JobName, JobPolicy> = {
  [JobName.ALERT_NOTICES]: {
    queue: QueueName.BACKGROUND,
    priority: 1,
    attempts: 1,
    backoffMs: 0,
  },
  [JobName.RISK_DISPATCH]: {
    queue: QueueName.BACKGROUND,
    priority: 2,
    attempts: 1,
    backoffMs: 0,
  },
  [JobName.RISK_EVALUATION]: {
    queue: QueueName.BACKGROUND,
    priority: 3,
    attempts: RISK_MAX_ATTEMPTS,
    backoffMs: MINUTE,
  },
  [JobName.REPORT_MAINTENANCE]: {
    queue: QueueName.BACKGROUND,
    priority: 4,
    attempts: 1,
    backoffMs: 0,
  },
  [JobName.ALERT_DETECTION]: {
    queue: QueueName.BACKGROUND,
    priority: 5,
    attempts: 3,
    backoffMs: MINUTE,
  },
  [JobName.TRACKING_GENERATION]: {
    queue: QueueName.BACKGROUND,
    priority: 6,
    attempts: 1,
    backoffMs: 0,
  },
  [JobName.REPORT_GENERATION]: {
    queue: QueueName.REPORTS,
    priority: 1,
    attempts: REPORT_MAX_ATTEMPTS,
    backoffMs: REPORT_RETRY_BASE_DELAY_MS,
  },
};

/** Jobs that repeat. The next run of the ones with one attempt is their retry. */
export const JOB_SCHEDULES: { name: JobName; everyMs: number }[] = [
  { name: JobName.RISK_DISPATCH, everyMs: 5 * SECOND },
  { name: JobName.ALERT_NOTICES, everyMs: MINUTE },
  { name: JobName.REPORT_MAINTENANCE, everyMs: MINUTE },
  { name: JobName.TRACKING_GENERATION, everyMs: 5 * MINUTE },
  // Detection reads every sheet: run it sparingly.
  { name: JobName.ALERT_DETECTION, everyMs: 15 * MINUTE },
];
