import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/auth-user.js';
import { RiskDimension, Role } from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { TenantTransactionRunner } from '../../../common/ports/tenant-transaction-runner.js';
import { toPage } from '../../../common/utils/to-page.js';
import { ScopeService } from '../../auth/index.js';
import { RiskDao } from '../dao/risk.dao.js';
import type { RiskHistoryQuery } from '../dto/risk.dto.js';
import { RISK_TRACKED_STATUSES } from '../rules/risk-defaults.js';
import { RiskEngine } from './risk-engine.service.js';

/**
 * The level of CONDONATION tells whether a plan was rejected, which a student
 * learns only from its operator (HU-15).
 */
const HIDDEN_FROM_STUDENTS: readonly RiskDimension[] = [
  RiskDimension.CONDONATION,
];

@Injectable()
export class RiskService {
  constructor(
    private readonly dao: RiskDao,
    private readonly scope: ScopeService,
    private readonly engine: RiskEngine,
    private readonly transactions: TenantTransactionRunner,
    private readonly audit: AuditLogger,
  ) {}

  /** Resolve the tenant before using any institution-specific client. */
  private async student(beneficiaryId: string, user: AuthUser) {
    const iesId = await this.dao.institutionOf(beneficiaryId);
    if (!iesId) throw new NotFoundException();
    await this.scope.assertStudentAccess(user, { id: beneficiaryId, iesId });
    return { beneficiaryId, iesId };
  }

  /** 409 for a beneficiary who left the program or already finished it. */
  private async assertTracked(student: {
    beneficiaryId: string;
    iesId: string;
  }) {
    const status = await this.dao.statusOf(
      student.beneficiaryId,
      student.iesId,
    );
    if (status && RISK_TRACKED_STATUSES.includes(status)) return;
    throw new ConflictException(
      'Risk is not recalculated for this beneficiary status.',
    );
  }

  /** Reads do not create assessments or consume jobs. */
  async current(beneficiaryId: string, periodId: string, user: AuthUser) {
    const student = await this.student(beneficiaryId, user);
    const hidden = hiddenDimensions(user);
    const rows = (await this.dao.current({ ...student, periodId })).filter(
      ({ dimension }) => !hidden.includes(dimension),
    );
    if (!rows.length) throw new NotFoundException('Assessment not found.');
    return rows;
  }

  /** Page individual assessments, optionally restricted to a period or dimension. */
  async history(
    beneficiaryId: string,
    query: RiskHistoryQuery,
    user: AuthUser,
  ) {
    const student = await this.student(beneficiaryId, user);
    const { data, total } = await this.dao.historyPage(
      student,
      query,
      hiddenDimensions(user),
    );
    return toPage(data, total, query);
  }

  /** Record the request even when unchanged inputs reuse an existing assessment. */
  async recalculate(
    beneficiaryId: string,
    periodId: string,
    reason: string,
    user: AuthUser,
  ) {
    const student = await this.student(beneficiaryId, user);
    if (!(await this.dao.periodExists(periodId)))
      throw new NotFoundException('Period not found.');
    await this.assertTracked(student);
    return this.transactions.run(student.iesId, async (tx) => {
      const rows = await this.engine.recalculate({ ...student, periodId }, tx);
      if (!rows?.length)
        throw new ConflictException(
          'Risk can only be recalculated for an open period.',
        );
      await this.audit.record(
        {
          userId: user.id,
          iesId: student.iesId,
          studentId: beneficiaryId,
          action: 'UPDATE',
          entity: 'risk_assessments',
          entityId: beneficiaryId,
          newValue: { periodId, assessmentIds: rows.map((row) => row.id) },
          reason,
        },
        tx,
      );
      return rows;
    });
  }
}

function hiddenDimensions(user: AuthUser): readonly RiskDimension[] {
  return user.role === Role.STUDENT ? HIDDEN_FROM_STUDENTS : [];
}
