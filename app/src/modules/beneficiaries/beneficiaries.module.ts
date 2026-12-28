import { ImportOperationDao } from './dao/import-operation.dao.js';
import { PrismaImportOperationDao } from './dao/prisma-import-operation.dao.js';
import { ImportIdempotencyService } from './services/import-idempotency.service.js';
import { Module } from '@nestjs/common';
import { CommonModule } from '../../common/common.module.js';
import { TenantTransactionRunner } from '../../common/ports/tenant-transaction-runner.js';
import { PrismaTenantTransactionRunner } from '../../database/prisma-tenant-transaction-runner.js';
import { IesModule } from '../ies/ies.module.js';
import { ProgramsModule } from '../programs/programs.module.js';
import { UsersModule } from '../users/users.module.js';
import { BeneficiariesController } from './beneficiaries.controller.js';
import { BeneficiariesService } from './beneficiaries.service.js';
import { BENEFICIARY_SERVICES } from './beneficiary-services.js';
import { BeneficiaryPromotionService } from './services/beneficiary-promotion.service.js';
import { BeneficiaryImportController } from './beneficiary-import.controller.js';
import { BeneficiaryImportService } from './beneficiary-import.service.js';
import { BeneficiaryDao } from './dao/beneficiary.dao.js';
import { PrismaBeneficiaryDao } from './dao/prisma-beneficiary.dao.js';
import { StudentAccountDao } from './dao/student-account.dao.js';
import { PrismaStudentAccountDao } from './dao/prisma-student-account.dao.js';
import { IesDirectory, IesServiceDirectory } from './ies-directory.js';
import {
  ProgramDirectory,
  ProgramsServiceDirectory,
} from './program-directory.js';

/** Beneficiary persistence lives in the schema of each IES (HU-06). */
@Module({
  imports: [CommonModule, IesModule, ProgramsModule, UsersModule],
  controllers: [BeneficiariesController, BeneficiaryImportController],
  providers: [
    ImportIdempotencyService,
    { provide: ImportOperationDao, useClass: PrismaImportOperationDao },
    ...BENEFICIARY_SERVICES,
    BeneficiaryImportService,
    { provide: BeneficiaryDao, useClass: PrismaBeneficiaryDao },
    { provide: StudentAccountDao, useClass: PrismaStudentAccountDao },
    {
      provide: TenantTransactionRunner,
      useClass: PrismaTenantTransactionRunner,
    },
    { provide: IesDirectory, useClass: IesServiceDirectory },
    { provide: ProgramDirectory, useClass: ProgramsServiceDirectory },
  ],
  exports: [
    BeneficiaryImportService,
    BeneficiariesService,
    BeneficiaryPromotionService,
  ],
})
export class BeneficiariesModule {}
