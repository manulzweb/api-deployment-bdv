import { Global, Module } from '@nestjs/common';
import { TenantTransactionRunner } from '../common/ports/tenant-transaction-runner.js';
import { DatabasePool } from './database-pool.js';
import { PrismaService } from './prisma.service.js';
import { PrismaTenantTransactionRunner } from './prisma-tenant-transaction-runner.js';
import { TenantPrismaService } from './tenant-prisma.service.js';

@Global()
@Module({
  providers: [
    DatabasePool,
    PrismaService,
    TenantPrismaService,
    {
      provide: TenantTransactionRunner,
      useClass: PrismaTenantTransactionRunner,
    },
  ],
  exports: [PrismaService, TenantPrismaService, TenantTransactionRunner],
})
export class PrismaModule {}
