import { describe, expect, it } from 'vitest';
import {
  AcademicStatus,
  PromotionClassification,
  PromotionExceptionStatus,
  PromotionResult,
  TrackingRecordStatus,
} from '../../../common/enums/index.js';
import type { PromotionCandidateData } from '../dao/promotion-evaluation.dao.js';
import type { PromotionEvaluationItem } from '../promotions.types.js';
import {
  evaluatePromotionRules,
  toPromotionMetrics,
} from './promotion-evaluator.rules.js';
import {
  selectPromotable,
  type PromotionRequest,
} from './promotion-selection.js';

const { ELIGIBLE, NOT_ELIGIBLE, REQUIRES_DECISION } = PromotionClassification;

const request = (
  beneficiaryId: string,
  status: TrackingRecordStatus | null,
  extra: {
    saved?: PromotionResult;
    programDurationSemesters?: number;
    decision?: 'PROMOTE' | 'NOT_PROMOTE';
    currentSemester?: number;
  } = {},
): PromotionRequest => ({
  candidate: {
    beneficiaryId,
    beneficiaryName: beneficiaryId,
    tracking: status && { status },
    currentSemester: extra.currentSemester ?? 1,
    programDurationSemesters: extra.programDurationSemesters ?? 8,
    promotionResult: extra.saved ?? null,
  } as PromotionCandidateData,
  decision: extra.decision ? { beneficiaryId, decision: extra.decision } : null,
  notes: null,
  selfReportSubmitted: false,
});

/** Academic status that classifies a closed sheet this way without rules. */
const STATUS_OF = {
  [ELIGIBLE]: AcademicStatus.PASSED,
  [REQUIRES_DECISION]: AcademicStatus.AT_RISK,
  [NOT_ELIGIBLE]: AcademicStatus.FAILED,
};

/** The student as they were when this evaluation was made. */
function whenEvaluated(
  item: PromotionEvaluationItem,
  current: PromotionRequest,
): PromotionRequest {
  const { tracking } = current.candidate;
  if (!tracking) return current;
  const sheet = {
    ...tracking,
    academicStatus: STATUS_OF[item.evaluation.computedClassification],
  };
  item.evaluation.evaluatedRules = evaluatePromotionRules({
    metrics: toPromotionMetrics(sheet, false),
    modelRules: [],
    globalRules: [],
  }).evaluatedRules;
  return { ...current, candidate: { ...current.candidate, tracking: sheet } };
}

const evaluation = (
  beneficiaryId: string,
  classification: PromotionClassification,
  exceptionStatus?: PromotionExceptionStatus,
) =>
  ({
    evaluation: {
      id: `eval-${beneficiaryId}`,
      beneficiaryId,
      currentSemester: 1,
      programDurationSemesters: 8,
      computedClassification: classification,
      effectiveClassification: classification,
    },
    selfReportSubmitted: false,
    exceptionRequest: exceptionStatus
      ? { status: exceptionStatus, reviewedById: 'admin' }
      : null,
  }) as PromotionEvaluationItem;

const select = (
  requests: PromotionRequest[],
  evaluations: PromotionEvaluationItem[],
  requested: string[] = [],
) =>
  selectPromotable({
    requests: requests.map((item) => {
      const found = evaluations.find(
        ({ evaluation: { beneficiaryId } }) =>
          beneficiaryId === item.candidate.beneficiaryId,
      );
      return found ? whenEvaluated(found, item) : item;
    }),
    requested: new Set(requested),
    evaluations: new Map(
      evaluations.map((item) => [item.evaluation.beneficiaryId, item]),
    ),
    period: { id: 'p-1', code: '2027-1' },
  });

const { CLOSED, OPEN } = TrackingRecordStatus;

describe('selectPromotable', () => {
  it('leaves out and counts students whose exception is still pending', () => {
    const pending = evaluation(
      'waiting',
      NOT_ELIGIBLE,
      PromotionExceptionStatus.PENDING,
    );

    const bulk = select([request('waiting', CLOSED)], [pending]);
    expect(bulk.ready).toEqual([]);
    expect(bulk).toMatchObject({ pendingException: 1, pendingTracking: 0 });

    expect(() =>
      select([request('waiting', CLOSED)], [pending], ['waiting']),
    ).toThrow('pending');

    const decided = select(
      [request('waiting', CLOSED, { decision: 'NOT_PROMOTE' })],
      [pending],
    );
    expect(decided.ready).toHaveLength(1);
  });

  it('leaves out students without a closed record instead of holding them back', () => {
    const selection = select(
      [
        request('closed', CLOSED),
        request('open', OPEN),
        request('without-record', null),
        request('done', CLOSED, { saved: PromotionResult.PROMOTED }),
      ],
      [evaluation('closed', ELIGIBLE), evaluation('open', NOT_ELIGIBLE)],
    );

    expect(selection.ready.map((r) => r.candidate.beneficiaryId)).toEqual([
      'closed',
    ]);
    expect(selection).toMatchObject({ alreadyPromoted: 1, pendingTracking: 2 });
  });

  it('accepts an open record with an approved exception or an explicit decision', () => {
    const selection = select(
      [
        request('exception', OPEN),
        request('decided', OPEN, { decision: 'NOT_PROMOTE' }),
      ],
      [
        evaluation(
          'exception',
          NOT_ELIGIBLE,
          PromotionExceptionStatus.APPROVED,
        ),
        evaluation('decided', NOT_ELIGIBLE),
      ],
      ['decided'],
    );

    expect(selection.ready).toHaveLength(2);
  });

  it('rejects a student named one by one who cannot be promoted', () => {
    expect(() =>
      select(
        [request('open', OPEN)],
        [evaluation('open', NOT_ELIGIBLE)],
        ['open'],
      ),
    ).toThrow('is not CLOSED');
    expect(() =>
      select(
        [request('done', CLOSED, { saved: PromotionResult.PROMOTED })],
        [],
        ['done'],
      ),
    ).toThrow('already been executed');
  });

  it.each([2, 0])(
    'rejects an evaluation made in another semester (now %i)',
    (currentSemester) => {
      expect(() =>
        select(
          [request('moved', CLOSED, { currentSemester })],
          [evaluation('moved', ELIGIBLE)],
        ),
      ).toThrow('evaluate again');
    },
  );

  it('skips a promoted student whose decision matches what was saved', () => {
    const repeated = (decision: 'PROMOTE' | 'NOT_PROMOTE') =>
      select(
        [
          request('done', CLOSED, {
            saved: PromotionResult.EXCEPTION_APPROVED,
            decision,
          }),
        ],
        [],
      );

    expect(repeated('PROMOTE').alreadyPromoted).toBe(1);
    expect(() => repeated('NOT_PROMOTE')).toThrow('already been executed');
  });

  it('rejects an evaluation made for a program of another length', () => {
    expect(() =>
      select(
        [request('moved', CLOSED, { programDurationSemesters: 10 })],
        [evaluation('moved', ELIGIBLE)],
      ),
    ).toThrow('program');
  });

  it('rejects an evaluation made before the sheet changed', () => {
    const item = evaluation('changed', ELIGIBLE);
    const evaluated = whenEvaluated(item, request('changed', CLOSED));
    const { candidate } = evaluated;
    const promote = (changes: object, decision = evaluated.decision) =>
      selectPromotable({
        requests: [
          {
            ...evaluated,
            decision,
            candidate: {
              ...candidate,
              tracking: { ...candidate.tracking, ...changes },
            } as PromotionCandidateData,
          },
        ],
        requested: new Set(),
        evaluations: new Map([['changed', item]]),
        period: { id: 'p-1', code: '2027-1' },
      });

    expect(promote({}).ready).toHaveLength(1);
    expect(() => promote({ academicStatus: AcademicStatus.FAILED })).toThrow(
      'evaluate again',
    );
    // Reopened: without a decision it waits, and with one it is outdated.
    expect(promote({ status: OPEN }).pendingTracking).toBe(1);
    expect(() =>
      promote(
        { status: OPEN },
        { beneficiaryId: 'changed', decision: 'PROMOTE' },
      ),
    ).toThrow('evaluate again');
  });

  it('rejects the whole execution when one student is unresolved', () => {
    const ready = request('ready', CLOSED);
    const evaluated = evaluation('ready', ELIGIBLE);

    expect(() => select([ready, request('new', CLOSED)], [evaluated])).toThrow(
      'has not been evaluated',
    );
    expect(() =>
      select(
        [ready, request('doubt', CLOSED)],
        [evaluated, evaluation('doubt', REQUIRES_DECISION)],
      ),
    ).toThrow('REQUIRES_DECISION');
  });
});
