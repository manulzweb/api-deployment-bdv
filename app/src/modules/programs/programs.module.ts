import { Module } from '@nestjs/common';
import { PrismaProgramBeneficiaryDao } from './dao/prisma-program-beneficiary.dao.js';
import { PrismaProgramDao } from './dao/prisma-program.dao.js';
import { ProgramBeneficiaryDao } from './dao/program-beneficiary.dao.js';
import { ProgramDao } from './dao/program.dao.js';
import { ProgramsController } from './programs.controller.js';
import { ProgramStatsController } from './program-stats.controller.js';
import { ProgramsService } from './programs.service.js';

/**
 * Academic programs of each IES (HU-02). Stored in the `programs` table, so
 * changes and their audit entries share a Prisma transaction. AuditLogWriter
 * comes from the global AuditModule.
 */
@Module({
  controllers: [ProgramsController, ProgramStatsController],
  providers: [
    ProgramsService,
    { provide: ProgramDao, useClass: PrismaProgramDao },
    { provide: ProgramBeneficiaryDao, useClass: PrismaProgramBeneficiaryDao },
  ],
  exports: [ProgramsService],
})
export class ProgramsModule {}
