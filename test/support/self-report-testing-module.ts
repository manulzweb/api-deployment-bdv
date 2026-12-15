import { AuthorizationService } from '@nestjs/authorization';
import { Test } from '@nestjs/testing';
import { vi } from 'vitest';
import type { AuthUser } from '../../src/common/decorators/index.js';
import { AccessPolicy } from '../../src/common/guards/access.policy.js';
import { AuditLogger } from '../../src/common/ports/audit-logger.js';
import { EventPublisher } from '../../src/common/ports/event-publisher.js';
import { TenantTransactionRunner } from '../../src/common/ports/tenant-transaction-runner.js';
import type { Page } from '../../src/common/dto/page.js';
import { toPage } from '../../src/common/utils/to-page.js';
import type { AcademicPeriod } from '../../src/modules/academic-periods/academic-periods.types.js';
import { AcademicPeriodsService } from '../../src/modules/academic-periods/services/academic-periods.service.js';
import { ScopeService } from '../../src/modules/auth/index.js';
import { SelfReportBeneficiaryLookup } from '../../src/modules/self-reports/beneficiary-lookup.js';
import { SelfReportFormDao } from '../../src/modules/self-reports/dao/self-report-form.dao.js';
import { SelfReportDao } from '../../src/modules/self-reports/dao/self-report.dao.js';
import { SelfReportContextService } from '../../src/modules/self-reports/services/self-report-context.service.js';
import { SelfReportQueryService } from '../../src/modules/self-reports/services/self-report-query.service.js';
import { SelfReportsService } from '../../src/modules/self-reports/services/self-reports.service.js';
import { SelfReportTrendCalculator } from '../../src/modules/self-reports/trend-calculator.js';
import {
  FakeTenantTransactionRunner,
  RecordingAuditLogger,
  RecordingEventPublisher,
} from './recording-ports.js';
import {
  FakeSelfReportBeneficiaryLookup,
  FakeSelfReportDao,
  FakeSelfReportFormDao,
  FakeSelfReportTrendCalculator,
} from './self-report-fakes.js';

/** Real AccessPolicy behind the real ScopeService, without the Nest guard. */
const policyBackedAuthorization = {
  can: (
    _policy: unknown,
    _rule: 'canAccessStudent',
    user: AuthUser,
    student: { id: string; iesId: string },
  ) => Promise.resolve(new AccessPolicy().canAccessStudent(user, student)),
};

/** The periods as the single page the periods service would answer. */
export function periodPage(periods: AcademicPeriod[]): Page<AcademicPeriod> {
  return toPage(periods, periods.length, { page: 1, limit: 100 });
}

/** Services of the self-reports over test doubles. Overrides replace a double. */
export async function buildSelfReportServices(
  overrides: {
    reports?: SelfReportDao;
    beneficiaries?: SelfReportBeneficiaryLookup;
    trends?: SelfReportTrendCalculator;
  } = {},
) {
  const doubles = {
    periods: {
      findAll: vi
        .fn<(query: unknown) => Promise<Page<AcademicPeriod>>>()
        .mockResolvedValue(periodPage([])),
    },
    forms: new FakeSelfReportFormDao(),
    reports: new FakeSelfReportDao(),
    beneficiaries: new FakeSelfReportBeneficiaryLookup(),
    trends: new FakeSelfReportTrendCalculator(),
    transactions: new FakeTenantTransactionRunner(),
    audit: new RecordingAuditLogger(),
    events: new RecordingEventPublisher(),
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      SelfReportContextService,
      SelfReportsService,
      SelfReportQueryService,
      ScopeService,
      { provide: AuthorizationService, useValue: policyBackedAuthorization },
      { provide: AcademicPeriodsService, useValue: doubles.periods },
      { provide: SelfReportFormDao, useValue: doubles.forms },
      {
        provide: SelfReportDao,
        useValue: overrides.reports ?? doubles.reports,
      },
      {
        provide: SelfReportBeneficiaryLookup,
        useValue: overrides.beneficiaries ?? doubles.beneficiaries,
      },
      {
        provide: SelfReportTrendCalculator,
        useValue: overrides.trends ?? doubles.trends,
      },
      { provide: TenantTransactionRunner, useValue: doubles.transactions },
      { provide: AuditLogger, useValue: doubles.audit },
      { provide: EventPublisher, useValue: doubles.events },
    ],
  }).compile();

  return {
    ...doubles,
    selfReports: moduleRef.get(SelfReportsService),
    queries: moduleRef.get(SelfReportQueryService),
  };
}
