import { Global, Module } from '@nestjs/common';
import { TenantTransactionRunner } from '../common/ports/tenant-transaction-runner.js';
import { ConsolidatedDataStatus } from '../common/ports/consolidated-data-status.js';
import { PrismaConsolidatedDataStatus } from './consolidated-views.js';
import { DatabasePool } from './database-pool.js';
import { PrismaService } from './prisma.service.js';
import { PrismaTenantTransactionRunner } from './prisma-tenant-transaction-runner.js';
import { TenantPrismaService } from './tenant-prisma.service.js';
import { TransactionRunner } from '../common/ports/transaction-runner.js';
import { AuditLogger } from '../common/ports/audit-logger.js';
import { PrismaTransactionRunner } from './prisma-transaction-runner.js';
import { PrismaAuditLogger } from './prisma-audit-logger.js';

@Global()
@Module({
  providers: [
    DatabasePool,
    PrismaService,
    { provide: TransactionRunner, useClass: PrismaTransactionRunner },
    { provide: AuditLogger, useClass: PrismaAuditLogger },
    {
      provide: ConsolidatedDataStatus,
      useClass: PrismaConsolidatedDataStatus,
    },
    TenantPrismaService,
    {
      provide: TenantTransactionRunner,
      useClass: PrismaTenantTransactionRunner,
    },
  ],
  exports: [
    PrismaService,
    TenantPrismaService,
    TenantTransactionRunner,
    TransactionRunner,
    AuditLogger,
    ConsolidatedDataStatus,
  ],
})
export class PrismaModule {}
