import { Global, Module } from '@nestjs/common';
import type { TestingModuleBuilder } from '@nestjs/testing';
import { AuditLogWriter } from '../../src/common/ports/audit-log-writer.js';
import { TransactionRunner } from '../../src/common/ports/transaction-runner.js';
import { AcademicPeriodsRepository } from '../../src/modules/academic-periods/repositories/academic-periods.repository.js';
import { InMemoryAcademicPeriodsRepository } from './in-memory/in-memory-academic-periods.repository.js';
import { InMemoryPeriodIesConfigRepository } from './in-memory/in-memory-period-ies-config.repository.js';
import { PeriodIesConfigRepository } from '../../src/modules/academic-periods/repositories/period-ies-config.repository.js';
import { IesRepository } from '../../src/modules/ies/repositories/ies.repository.js';
import { InMemoryIesRepository } from './in-memory/in-memory-ies.repository.js';
import {
  FakeTransactionRunner,
  RecordingAuditLogWriter,
} from './recording-ports.js';

/** Global ports that PrismaModule and AuditModule bind in the real app. */
@Global()
@Module({
  providers: [
    { provide: TransactionRunner, useClass: FakeTransactionRunner },
    { provide: AuditLogWriter, useClass: RecordingAuditLogWriter },
  ],
  exports: [TransactionRunner, AuditLogWriter],
})
export class InMemoryPersistenceModule {}

/** Swaps the Prisma repositories for in-memory ones, so no database is needed. */
export function useInMemoryRepositories(
  builder: TestingModuleBuilder,
): TestingModuleBuilder {
  return builder
    .overrideProvider(IesRepository)
    .useClass(InMemoryIesRepository)
    .overrideProvider(AcademicPeriodsRepository)
    .useClass(InMemoryAcademicPeriodsRepository)
    .overrideProvider(PeriodIesConfigRepository)
    .useClass(InMemoryPeriodIesConfigRepository);
}
