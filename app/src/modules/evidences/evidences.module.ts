import { Module } from '@nestjs/common';
import { CommonModule } from '../../common/common.module.js';
import { TenantTransactionRunner } from '../../common/ports/tenant-transaction-runner.js';
import { PrismaTenantTransactionRunner } from '../../database/prisma-tenant-transaction-runner.js';
import { AcademicPeriodsModule } from '../academic-periods/academic-periods.module.js';
import { BeneficiariesModule } from '../beneficiaries/beneficiaries.module.js';
import { IesModule } from '../ies/ies.module.js';
import { StorageModule } from '../storage/storage.module.js';
import {
  BeneficiariesServiceDirectory,
  BeneficiaryDirectory,
} from './beneficiary-directory.js';
import { EvidenceDao } from './dao/evidence.dao.js';
import { PrismaEvidenceDao } from './dao/prisma-evidence.dao.js';
import { EvidencesController } from './evidences.controller.js';
import { EvidencesService } from './evidences.service.js';
import {
  IesFolderDirectory,
  IesServiceFolderDirectory,
} from './ies-folder-directory.js';
import {
  AcademicPeriodsDirectory,
  PeriodDirectory,
} from './period-directory.js';

/** Evidence files of the beneficiaries, stored in the folder of each IES. */
@Module({
  imports: [
    CommonModule,
    StorageModule,
    BeneficiariesModule,
    IesModule,
    AcademicPeriodsModule,
  ],
  controllers: [EvidencesController],
  providers: [
    EvidencesService,
    { provide: EvidenceDao, useClass: PrismaEvidenceDao },
    {
      provide: TenantTransactionRunner,
      useClass: PrismaTenantTransactionRunner,
    },
    { provide: BeneficiaryDirectory, useClass: BeneficiariesServiceDirectory },
    { provide: PeriodDirectory, useClass: AcademicPeriodsDirectory },
    { provide: IesFolderDirectory, useClass: IesServiceFolderDirectory },
  ],
})
export class EvidencesModule {}
