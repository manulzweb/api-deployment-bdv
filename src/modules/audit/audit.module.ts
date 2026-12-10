import { Global, Module } from '@nestjs/common';
import { AuditController } from './audit.controller.js';
import { AuditService } from './audit.service.js';

/**
 * Módulo transversal de Auditoría y Trazabilidad.
 *
 * Es @Global para que cualquier módulo (incluido Auth) pueda inyectar
 * AuditService sin declarar imports adicionales:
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
