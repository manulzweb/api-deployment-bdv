import type { AuditLogger } from '../../src/common/ports/audit-logger.js';
import type { TenantTransactionRunner } from '../../src/common/ports/tenant-transaction-runner.js';
import type { ScopeService } from '../../src/modules/auth/index.js';
import { BeneficiariesService } from '../../src/modules/beneficiaries/beneficiaries.service.js';
import type { BeneficiaryDao } from '../../src/modules/beneficiaries/dao/beneficiary.dao.js';
import type { StudentAccountDao } from '../../src/modules/beneficiaries/dao/student-account.dao.js';
import type { IesDirectory } from '../../src/modules/beneficiaries/ies-directory.js';
import type { ProgramDirectory } from '../../src/modules/beneficiaries/program-directory.js';
import { BeneficiaryAccessService } from '../../src/modules/beneficiaries/services/beneficiary-access.service.js';
import { BeneficiaryEvents } from '../../src/modules/beneficiaries/services/beneficiary-events.service.js';
import { BeneficiaryPromotionService } from '../../src/modules/beneficiaries/services/beneficiary-promotion.service.js';
import { BeneficiaryRegistrationService } from '../../src/modules/beneficiaries/services/beneficiary-registration.service.js';
import { BeneficiaryStatusService } from '../../src/modules/beneficiaries/services/beneficiary-status.service.js';
import { BeneficiaryStatusWriter } from '../../src/modules/beneficiaries/services/beneficiary-status-writer.service.js';
import { BeneficiaryTransactions } from '../../src/modules/beneficiaries/services/beneficiary-transactions.service.js';
import { BeneficiaryUpdateService } from '../../src/modules/beneficiaries/services/beneficiary-update.service.js';
import { EnrollmentService } from '../../src/modules/beneficiaries/services/enrollment.service.js';
import { StudentAccountsService } from '../../src/modules/beneficiaries/services/student-accounts.service.js';
import { StudentInvitations } from '../../src/modules/beneficiaries/services/student-invitations.service.js';
import type { AccountInvitation } from '../../src/modules/users/account-invitation.js';

interface Services {
  queries: BeneficiariesService;
  registration: BeneficiaryRegistrationService;
  updates: BeneficiaryUpdateService;
  statuses: BeneficiaryStatusService;
  promotion: BeneficiaryPromotionService;
}

/** Every use case behind one object, so a suite can chain them. */
export type BeneficiaryOperations = ReturnType<typeof join>;

function join(services: Services) {
  const { queries, registration, updates, statuses, promotion } = services;
  return {
    findAll: queries.findAll.bind(queries),
    findOne: queries.findOne.bind(queries),
    create: registration.create.bind(registration),
    validateRegistration: registration.validateRegistration.bind(registration),
    update: updates.update.bind(updates),
    updateStatus: statuses.updateStatus.bind(statuses),
    graduateForPromotion: promotion.graduate.bind(promotion),
  };
}

/** The use cases of a testing module that provides BENEFICIARY_SERVICES. */
export function beneficiaryOperationsOf(moduleRef: {
  get<T>(token: new (...args: never[]) => T): T;
}): BeneficiaryOperations {
  return join({
    queries: moduleRef.get(BeneficiariesService),
    registration: moduleRef.get(BeneficiaryRegistrationService),
    updates: moduleRef.get(BeneficiaryUpdateService),
    statuses: moduleRef.get(BeneficiaryStatusService),
    promotion: moduleRef.get(BeneficiaryPromotionService),
  });
}

/** The use cases over the given adapters, without a Nest module. */
export function buildBeneficiaryOperations(adapters: {
  dao: BeneficiaryDao;
  transactions: TenantTransactionRunner;
  audit: AuditLogger;
  scope: ScopeService;
  iesDirectory: IesDirectory;
  programs: ProgramDirectory;
  studentAccounts: StudentAccountDao;
  invitation: AccountInvitation;
}): BeneficiaryOperations {
  const { dao, audit, studentAccounts } = adapters;
  const access = new BeneficiaryAccessService(dao, adapters.scope);
  const enrollment = new EnrollmentService(
    dao,
    adapters.iesDirectory,
    adapters.programs,
  );
  const accounts = new StudentAccountsService(studentAccounts);
  const transactions = new BeneficiaryTransactions(adapters.transactions);
  const invitations = new StudentInvitations(
    studentAccounts,
    adapters.invitation,
  );
  const events = new BeneficiaryEvents();
  const writer = new BeneficiaryStatusWriter(dao, audit);
  return join({
    queries: new BeneficiariesService(dao, access),
    registration: new BeneficiaryRegistrationService(
      dao,
      access,
      enrollment,
      accounts,
      transactions,
      audit,
      invitations,
      events,
    ),
    updates: new BeneficiaryUpdateService(
      dao,
      access,
      enrollment,
      accounts,
      transactions,
      audit,
      invitations,
    ),
    statuses: new BeneficiaryStatusService(
      access,
      transactions,
      writer,
      events,
    ),
    promotion: new BeneficiaryPromotionService(dao, writer, audit),
  });
}
