import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import { PeriodStatus } from '../../../common/enums/index.js';
import type { AcademicPeriod } from '../../academic-periods/academic-periods.types.js';
import { AcademicPeriodsService } from '../../academic-periods/services/academic-periods.service.js';
import { SelfReportBeneficiaryLookup } from '../beneficiary-lookup.js';
import { findOpenWindow } from '../rules/self-report-window.js';
import {
  studentIdentityOf,
  type StudentIdentity,
} from '../rules/student-identity.js';
import { isScoringComplete } from '../rules/trend-scoring.js';
import type {
  OpenSelfReportWindow,
  SelfReportBeneficiary,
  SelfReportForm,
} from '../self-reports.types.js';
import { SelfReportFormCatalog } from './self-report-form-catalog.service.js';

/** Largest page the periods list accepts (`paginationSchema`). */
const PERIOD_PAGE_SIZE = 100;

/** Who is answering, which window is open and which form applies. */
@Injectable()
export class SelfReportContextService {
  private readonly logger = new Logger(SelfReportContextService.name);

  constructor(
    private readonly periods: AcademicPeriodsService,
    private readonly forms: SelfReportFormCatalog,
    private readonly beneficiaries: SelfReportBeneficiaryLookup,
  ) {}

  /** The beneficiary and IES of a STUDENT account, read from the database at login. */
  studentOf(user: AuthUser): StudentIdentity {
    if (user.scope.type !== 'STUDENT') {
      throw new ForbiddenException('Only students answer self-reports.');
    }
    return studentIdentityOf(user.scope);
  }

  /**
   * The window open at `now`. Only OPEN periods count (provisional: a
   * SCHEDULED or CLOSED period takes no submissions until it is decided).
   */
  async openWindow(now: Date): Promise<OpenSelfReportWindow | null> {
    return findOpenWindow(await this.openPeriods(), now);
  }

  /**
   * Every OPEN period. The periods service pages its list, and an overlap in
   * a later page must still be detected, so every page is read.
   */
  private async openPeriods(): Promise<AcademicPeriod[]> {
    const periods: AcademicPeriod[] = [];
    for (let page = 1; ; page += 1) {
      const { data, meta } = await this.periods.findAll({
        page,
        limit: PERIOD_PAGE_SIZE,
        status: PeriodStatus.OPEN,
      });
      periods.push(...data);
      if (!meta.hasNext) return periods;
    }
  }

  /** Like {@link openWindow}, but answers 409 outside every window. */
  async requireOpenWindow(now: Date): Promise<OpenSelfReportWindow> {
    const window = await this.openWindow(now);
    if (!window) {
      throw new ConflictException('No self-report window is open now.');
    }
    return window;
  }

  /**
   * The version students answer now, or null when it cannot be answered:
   * there is none, it is in the old format, or its scoring is incomplete
   * (no approved scores or bands). Never a default trend instead.
   */
  async answerableForm(): Promise<SelfReportForm | null> {
    const form = await this.forms.current();
    if (!form || form.legacy || !isScoringComplete(form)) return null;
    return form;
  }

  /** Like {@link answerableForm}, but answers 409 when there is none. */
  async requireAnswerableForm(): Promise<SelfReportForm> {
    const form = await this.answerableForm();
    if (!form) {
      throw new ConflictException(
        'The self-report form is not ready: it needs an approved scoring.',
      );
    }
    return form;
  }

  /**
   * The beneficiary behind the session: 404 when it is missing, and also
   * when the lookup answers with a record that is not the student's own.
   */
  async beneficiaryOf(
    user: AuthUser,
    student: StudentIdentity,
  ): Promise<SelfReportBeneficiary> {
    const beneficiary = await this.beneficiaries.find(
      user,
      student.beneficiaryId,
    );
    if (!beneficiary) {
      throw new NotFoundException('The student record does not exist.');
    }
    if (
      beneficiary.id !== student.beneficiaryId ||
      beneficiary.iesId !== student.iesId
    ) {
      // Fail closed: a lookup that answers with another record is a defect.
      // No ids are logged: they identify a student.
      this.logger.error('The beneficiary lookup returned another record.');
      throw new NotFoundException('The student record does not exist.');
    }
    return beneficiary;
  }
}
