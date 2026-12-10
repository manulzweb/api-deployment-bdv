// src/mail/mail.service.ts
import { Injectable } from '@nestjs/common';
import { MailerService } from '@nestjs-modules/mailer';

@Injectable()
export class MailService {
  constructor(private readonly mailerService: MailerService) {}

  async enviarRecuperacionPassword(
    email: string,
    nombre: string,
    resetUrl: string,
  ): Promise<void> {
    const safeNombre = this.escapeHtml(nombre);
    const safeResetUrl = encodeURI(resetUrl);

    await this.mailerService.sendMail({
      to: email,
      subject: 'Recuperación de contraseña - Beca de tu Vida',
      text: [
        `Hola, ${nombre}.`,
        '',
        'Recibimos una solicitud para restablecer tu contraseña en la plataforma institucional Beca de tu Vida.',
        'Para crear una nueva contraseña, abre el siguiente enlace (expira en 15 minutos y solo puede usarse una vez):',
        safeResetUrl,
        '',
        'Si no solicitaste este cambio, puedes ignorar este mensaje. Tu contraseña actual seguirá vigente.',
      ].join('\n'),
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1f2937;">
          <div style="padding: 24px; border: 1px solid #e5e7eb; border-radius: 8px;">
            <h2 style="margin-top: 0; color: #0f4c81;">Beca de tu Vida</h2>
            <p>Hola, <strong>${safeNombre}</strong>.</p>
            <p>Recibimos una solicitud para restablecer tu contraseña en la plataforma institucional <strong>Beca de tu Vida</strong>.</p>
            <p>Haz clic en el siguiente botón para crear una nueva contraseña. Por seguridad, este enlace expira en <strong>15 minutos</strong> y solo puede usarse una vez.</p>
            <p style="margin: 28px 0;">
              <a href="${safeResetUrl}" style="display:inline-block;padding:12px 20px;background:#0f4c81;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;">
                Restablecer contraseña
              </a>
            </p>
            <p style="font-size: 13px; color: #4b5563;">Si el botón no funciona, copia y pega este enlace en tu navegador:</p>
            <p style="font-size: 13px; word-break: break-all; color: #0f4c81;">${safeResetUrl}</p>
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 20px 0;" />
            <p style="margin-bottom: 0; font-size: 12px; color: #6b7280;">
              Si no solicitaste este cambio, puedes ignorar este mensaje. Tu contraseña actual seguirá vigente.
            </p>
          </div>
        </div>
      `,
    });
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
}
