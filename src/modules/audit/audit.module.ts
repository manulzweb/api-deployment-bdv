import { Global, Module } from '@nestjs/common';
import { AuditController } from './audit.controller.js';
import { AuditService } from './audit.service.js';

/**
 * Cross-cutting Audit and Traceability module.
 *
 * It is @Global so any module (including Auth) can inject AuditService without
 * declaring additional imports:
 *
 *   constructor(private readonly auditService: AuditService) {}
 */
@Global()
@Module({
  controllers: [AuditController],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
