import { Global, Module } from '@nestjs/common';
import { AuditLogWriter } from '../../common/ports/audit-log-writer.js';
import { AuditController } from './audit.controller.js';
import { AuditService } from './audit.service.js';

/**
 * Global, so any module can inject AuditService without importing it. It also
 * binds the AuditLogWriter port used by the global AuditInterceptor.
 */
@Global()
@Module({
  controllers: [AuditController],
  providers: [
    AuditService,
    { provide: AuditLogWriter, useExisting: AuditService },
  ],
  exports: [AuditService, AuditLogWriter],
})
export class AuditModule {}
