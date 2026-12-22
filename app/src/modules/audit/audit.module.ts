import { Global, Module } from '@nestjs/common';
import { AuditLogWriter } from '../../common/ports/audit-log-writer.js';
import { AuditController } from './audit.controller.js';
import { AuditService } from './audit.service.js';
import { AuditLogDao } from './dao/audit-log.dao.js';
import { PrismaAuditLogDao } from './dao/prisma-audit-log.dao.js';

/**
 * Global, so any module can inject AuditService without importing it. It also
 * binds the AuditLogWriter port used by the global AuditInterceptor.
 */
@Global()
@Module({
  controllers: [AuditController],
  providers: [
    { provide: AuditLogDao, useClass: PrismaAuditLogDao },
    AuditService,
    { provide: AuditLogWriter, useExisting: AuditService },
  ],
  exports: [AuditService, AuditLogWriter],
})
export class AuditModule {}
