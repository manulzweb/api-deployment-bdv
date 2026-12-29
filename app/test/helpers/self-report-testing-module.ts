import { AuthorizationService } from '@nestjs/authorization';
import { Test } from '@nestjs/testing';
import { vi } from 'vitest';
import type { AuthUser } from '../../src/common/decorators/index.js';
import { AccessPolicy } from '../../src/common/guards/access.policy.js';
import { AuditLogger } from '../../src/common/ports/audit-logger.js';
import { EventPublisher } from '../../src/common/ports/event-publisher.js';
import { StudentRiskRefresher } from '../../src/common/ports/student-risk-refresher.js';
import { TransactionRunner } from '../../src/common/ports/transaction-runner.js';
import { TenantTransactionRunner } from '../../src/common/ports/tenant-transaction-runner.js';
import type { Page } from '../../src/common/dto/page.js';
import { toPage } from '../../src/common/utils/to-page.js';
import type { AcademicPeriod } from '../../src/modules/academic-periods/academic-periods.types.js';
import { AcademicPeriodsService } from '../../src/modules/academic-periods/services/academic-periods.service.js';
import { ScopeService } from '../../src/modules/auth/index.js';
import { SelfReportBeneficiaryLookup } from '../../src/modules/self-reports/beneficiary-lookup.js';
import { SelfReportFormDao } from '../../src/modules/self-reports/dao/self-report-form.dao.js';
import { SelfReportQuestionDao } from '../../src/modules/self-reports/dao/self-report-question.dao.js';
import { SelfReportDao } from '../../src/modules/self-reports/dao/self-report.dao.js';
import { SelfReportContextService } from '../../src/modules/self-reports/services/self-report-context.service.js';
import { SelfReportExportService } from '../../src/modules/self-reports/services/self-report-export.service.js';
import { SelfReportFormCatalog } from '../../src/modules/self-reports/services/self-report-form-catalog.service.js';
import { SelfReportFormsService } from '../../src/modules/self-reports/services/self-report-forms.service.js';
import { SelfReportQueryService } from '../../src/modules/self-reports/services/self-report-query.service.js';
import { SelfReportsService } from '../../src/modules/self-reports/services/self-reports.service.js';
import { syntheticBank, syntheticForm } from '../fixtures/self-reports.js';
import {
  FakeTenantTransactionRunner,
  FakeTransactionRunner,
  RecordingAuditLogger,
  RecordingEventPublisher,
} from '../fakes/recording-ports.js';
import {
  FakeSelfReportBeneficiaryLookup,
  FakeSelfReportDao,
  FakeSelfReportFormDao,
  FakeSelfReportQuestionDao,
} from '../fakes/self-report-fakes.js';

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

/**
 * Services of the self-reports over test doubles: the synthetic bank and
 * its version 1 as the current form. Overrides replace a double.
 */
export async function buildSelfReportServices(
  overrides: {
    reports?: SelfReportDao;
    beneficiaries?: SelfReportBeneficiaryLookup;
  } = {},
) {
  const forms = new FakeSelfReportFormDao();
  forms.versions.push(syntheticForm());
  const doubles = {
    periods: {
      findAll: vi
        .fn<(query: unknown) => Promise<Page<AcademicPeriod>>>()
        .mockResolvedValue(periodPage([])),
    },
    questions: new FakeSelfReportQuestionDao(syntheticBank()),
    forms,
    reports: new FakeSelfReportDao(),
    beneficiaries: new FakeSelfReportBeneficiaryLookup(),
    transactions: new FakeTenantTransactionRunner(),
    publicTransactions: new FakeTransactionRunner(),
    audit: new RecordingAuditLogger(),
    events: new RecordingEventPublisher(),
    risk: { refresh: vi.fn<StudentRiskRefresher['refresh']>() },
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      SelfReportFormCatalog,
      SelfReportFormsService,
      SelfReportContextService,
      SelfReportsService,
      SelfReportQueryService,
      SelfReportExportService,
      ScopeService,
      { provide: AuthorizationService, useValue: policyBackedAuthorization },
      { provide: AcademicPeriodsService, useValue: doubles.periods },
      { provide: SelfReportQuestionDao, useValue: doubles.questions },
      { provide: SelfReportFormDao, useValue: doubles.forms },
      {
        provide: SelfReportDao,
        useValue: overrides.reports ?? doubles.reports,
      },
      {
        provide: SelfReportBeneficiaryLookup,
        useValue: overrides.beneficiaries ?? doubles.beneficiaries,
      },
      { provide: TenantTransactionRunner, useValue: doubles.transactions },
      { provide: TransactionRunner, useValue: doubles.publicTransactions },
      { provide: AuditLogger, useValue: doubles.audit },
      { provide: EventPublisher, useValue: doubles.events },
      { provide: StudentRiskRefresher, useValue: doubles.risk },
    ],
  }).compile();

  return {
    ...doubles,
    selfReports: moduleRef.get(SelfReportsService),
    formsService: moduleRef.get(SelfReportFormsService),
    queries: moduleRef.get(SelfReportQueryService),
    exports: moduleRef.get(SelfReportExportService),
  };
}
