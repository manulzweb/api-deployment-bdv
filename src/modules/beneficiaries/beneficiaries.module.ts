import { Module } from '@nestjs/common';
import { CommonModule } from '../../common/common.module.js';
import { IesModule } from '../ies/ies.module.js';
import { BeneficiariesController } from './beneficiaries.controller.js';
import { BeneficiariesService } from './beneficiaries.service.js';
import { BeneficiaryImportService } from './beneficiary-import.service.js';
import { BeneficiaryDao } from './dao/beneficiary.dao.js';
import { PendingBeneficiaryDao } from './dao/pending-beneficiary.dao.js';
import { IesDirectory, IesServiceDirectory } from './ies-directory.js';
import {
  PendingProgramDirectory,
  ProgramDirectory,
} from './program-directory.js';

/**
 * `BeneficiaryImportController` (POST /beneficiaries/import) is deliberately
 * left out of `controllers` until its proposed contract is approved; the
 * import service is exported so tests can mount that controller.
 */
@Module({
  imports: [CommonModule, IesModule],
  controllers: [BeneficiariesController],
  providers: [
    BeneficiariesService,
    BeneficiaryImportService,
    { provide: BeneficiaryDao, useClass: PendingBeneficiaryDao },
    { provide: IesDirectory, useClass: IesServiceDirectory },
    { provide: ProgramDirectory, useClass: PendingProgramDirectory },
  ],
  exports: [BeneficiaryImportService],
})
export class BeneficiariesModule {}
