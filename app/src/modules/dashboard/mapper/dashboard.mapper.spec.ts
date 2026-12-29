import { describe, expect, it } from 'vitest';
import type { DashboardRows } from '../dashboard.types.js';
import { toDashboardAnalytics } from './dashboard.mapper.js';

const EMPTY: DashboardRows = {
  statuses: [],
  tracking: [],
  academic: [],
  risks: [],
  dimensions: [],
  plans: [],
  byInstitution: [],
  byProgram: [],
};

describe('toDashboardAnalytics', () => {
  it('answers zeros, not NaN, when there is no data', () => {
    const analytics = toDashboardAnalytics(EMPTY);

    expect(analytics.beneficiaries).toEqual({
      total: 0,
      active: 0,
      byStatus: {},
    });
    expect(analytics.tracking).toMatchObject({
      completionPct: 0,
      normalizedGrade: null,
      attendancePct: null,
    });
    expect(analytics.risk.withoutData).toBe(0);
    expect(analytics.plans.total).toBe(0);
    expect(analytics.byProgram).toEqual([]);
  });

  it('counts the students never assessed as without data', () => {
    const { risk } = toDashboardAnalytics({
      ...EMPTY,
      statuses: [
        { key: 'ACTIVE', count: 8n },
        { key: 'SUSPENDED', count: 2n },
      ],
      risks: [
        { key: 'HIGH', count: 3n },
        { key: 'NO_DATA', count: 1n },
      ],
      dimensions: [
        { dimension: 'ACADEMIC', level: 'HIGH', count: 3n },
        { dimension: 'ACADEMIC', level: 'LOW', count: 2n },
      ],
    });

    // 10 students, 3 with a level: 1 assessed without data + 6 never assessed.
    expect(risk).toEqual({
      high: 3,
      withoutData: 7,
      byLevel: { HIGH: 3, NO_DATA: 1 },
      byDimension: { ACADEMIC: { HIGH: 3, LOW: 2 } },
    });
  });

  it('does not tell a student that a plan was rejected', () => {
    const rows: DashboardRows = {
      ...EMPTY,
      dimensions: [
        { dimension: 'ACADEMIC', level: 'LOW', count: 1n },
        { dimension: 'CONDONATION', level: 'HIGH', count: 1n },
      ],
      plans: [{ key: 'REJECTED', count: 1n }],
    };

    const seen = toDashboardAnalytics(rows, { forStudent: true });
    expect(seen.risk.byDimension).toEqual({ ACADEMIC: { LOW: 1 } });
    expect(seen.plans).toEqual({ total: 1, inProgress: 0, pendingReview: 1 });
    expect(toDashboardAnalytics(rows).risk.byDimension).toHaveProperty(
      'CONDONATION',
    );
  });

  it('rounds the completion to one decimal and splits the pending records', () => {
    const { tracking, plans, byInstitution, byProgram } = toDashboardAnalytics({
      ...EMPTY,
      tracking: [{ total: 3n, closed: 1n, normalized: 81.5, attendance: 90 }],
      academic: [{ key: 'AT_RISK', count: 2n }],
      plans: [
        { key: 'IN_REVIEW', count: 2n },
        { key: 'REJECTED', count: 1n },
      ],
      byInstitution: [
        {
          iesId: 'ies-1',
          name: 'IES Caribe',
          beneficiaries: 5n,
          riskByLevel: { LOW: 5 },
          pendingTracking: 2n,
        },
      ],
      byProgram: [
        {
          programId: 'program-1',
          name: 'Systems Engineering',
          beneficiaries: 5n,
          riskByLevel: { HIGH: 1, LOW: 4 },
          pendingTracking: 2n,
        },
      ],
    });

    expect(tracking).toMatchObject({
      total: 3,
      closed: 1,
      pending: 2,
      completionPct: 33.3,
      atRisk: 2,
      passed: 0,
    });
    expect(plans).toEqual({ total: 3, inProgress: 0, pendingReview: 2 });
    expect(byInstitution[0]).toMatchObject({ highRisk: 0, pendingTracking: 2 });
    expect(byProgram[0]).toEqual({
      programId: 'program-1',
      name: 'Systems Engineering',
      beneficiaries: 5,
      highRisk: 1,
      riskByLevel: { HIGH: 1, LOW: 4 },
      pendingTracking: 2,
    });
  });
});
