import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { MailService } from '../mail/mail.service.js';
import { AuditService } from '../modules/audit/audit.service.js';
import { AccionAuditoria } from '../generated/prisma/enums.js';
import { registerAuthCallbacks } from './auth.config.js';

/**
 * Puente entre la instancia de Better Auth (creada fuera de NestJS) y los
 * servicios de la aplicación: al arrancar registra en Better Auth los
 * callbacks que usan `MailerService` (envío institucional) y
 * `AuditService` (registro en `bitacora`, sin contraseñas ni tokens).
 */
@Injectable()
export class AuthBridgeService implements OnModuleInit {
  private readonly logger = new Logger(AuthBridgeService.name);

  constructor(
    private readonly mailService: MailService,
    private readonly auditService: AuditService,
  ) {}

  onModuleInit(): void {
    registerAuthCallbacks({
      sendResetPassword: async ({ user, url }) => {
        await this.mailService.enviarRecuperacionPassword(
          user.email,
          user.name,
          url,
        );
      },
      onPasswordReset: async ({ user }) => {
        try {
          await this.auditService.registrar({
            usuarioId: user.id,
            usuarioRol: 'USUARIO',
            accion: AccionAuditoria.ACTUALIZAR,
            entidad: 'Usuario',
            entidadId: user.id,
            motivo: 'Restablecimiento de contraseña (Better Auth)',
            valorNuevo: { evento: 'password_reset' },
          });
        } catch (error) {
          // La auditoría no debe tumbar el restablecimiento ya aplicado.
          this.logger.error(
            `No se pudo registrar el restablecimiento de contraseña del usuario ${user.id}`,
            error instanceof Error ? error.stack : undefined,
          );
        }
      },
    });
  }
}
