import { BeneficiariesService } from './beneficiaries.service.js';
import { BeneficiaryAccessService } from './services/beneficiary-access.service.js';
import { BeneficiaryEvents } from './services/beneficiary-events.service.js';
import { BeneficiaryPromotionService } from './services/beneficiary-promotion.service.js';
import { BeneficiaryRegistrationService } from './services/beneficiary-registration.service.js';
import { BeneficiaryStatusService } from './services/beneficiary-status.service.js';
import { BeneficiaryStatusWriter } from './services/beneficiary-status-writer.service.js';
import { BeneficiaryTransactions } from './services/beneficiary-transactions.service.js';
import { BeneficiaryUpdateService } from './services/beneficiary-update.service.js';
import { EnrollmentService } from './services/enrollment.service.js';
import { StudentAccountsService } from './services/student-accounts.service.js';
import { StudentInvitations } from './services/student-invitations.service.js';

/** The services of the module, without its adapters (DAOs and directories). */
export const BENEFICIARY_SERVICES = [
  BeneficiariesService,
  BeneficiaryAccessService,
  BeneficiaryEvents,
  BeneficiaryPromotionService,
  BeneficiaryRegistrationService,
  BeneficiaryStatusService,
  BeneficiaryStatusWriter,
  BeneficiaryTransactions,
  BeneficiaryUpdateService,
  EnrollmentService,
  StudentAccountsService,
  StudentInvitations,
];
