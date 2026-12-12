import { Injectable } from '@nestjs/common';
import { MailerService } from '@nestjs-modules/mailer';
import { fileURLToPath } from 'node:url';
import { RESET_LINK_TTL_MINUTES } from '../../config/password-reset.js';

/**
 * Logo embedded inline (CID) so mail clients show it without loading remote
 * images. Resolved relative to this file: works from src/ (dev, tests) and from
 * dist/ (nest-cli.json copies src/images as assets).
 */
const LOGO_ALCALDIA_PATH = fileURLToPath(
  new URL('../../images/logo_alcaldia.png', import.meta.url),
);
const LOGO_ALCALDIA_CID = 'logo-alcaldia';

@Injectable()
export class MailService {
  constructor(private readonly mailerService: MailerService) {}

  async sendPasswordRecoveryEmail(
    email: string,
    name: string,
    resetUrl: string,
  ): Promise<void> {
    const safeName = this.escapeHtml(name);
    const safeResetUrl = encodeURI(resetUrl);

    await this.mailerService.sendMail({
      to: email,
      subject: 'Password recovery - Beca de tu Vida',
      text: [
        `Hello, ${name}.`,
        '',
        'We received a request to reset your password on the Beca de tu Vida platform.',
        `To choose a new password, open this link (it expires in ${RESET_LINK_TTL_MINUTES} minutes and works only once):`,
        safeResetUrl,
        '',
        'If you did not ask for this change, ignore this message. Your current password stays valid.',
      ].join('\n'),
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1f2937;">
          <div style="padding: 24px; border: 1px solid #e5e7eb; border-radius: 8px;">
            <div style="text-align: center; margin-bottom: 16px;">
              <img src="cid:${LOGO_ALCALDIA_CID}" alt="Mayor's Office" width="180" style="display:inline-block;width:180px;max-width:100%;height:auto;border:0;" />
            </div>
            <h2 style="margin-top: 0; color: #0f4c81;">Beca de tu Vida</h2>
            <p>Hello, <strong>${safeName}</strong>.</p>
            <p>We received a request to reset your password on the <strong>Beca de tu Vida</strong> platform.</p>
            <p>Click the button below to choose a new password. For your security, this link expires in <strong>${RESET_LINK_TTL_MINUTES} minutes</strong> and works only once.</p>
            <p style="margin: 28px 0;">
              <a href="${safeResetUrl}" style="display:inline-block;padding:12px 20px;background:#0f4c81;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;">
                Reset password
              </a>
            </p>
            <p style="font-size: 13px; color: #4b5563;">If the button does not work, copy and paste this link into your browser:</p>
            <p style="font-size: 13px; word-break: break-all; color: #0f4c81;">${safeResetUrl}</p>
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 20px 0;" />
            <p style="margin-bottom: 0; font-size: 12px; color: #6b7280;">
              If you did not ask for this change, ignore this message. Your current password stays valid.
            </p>
          </div>
        </div>
      `,
      attachments: [
        {
          filename: 'logo_alcaldia.png',
          path: LOGO_ALCALDIA_PATH,
          cid: LOGO_ALCALDIA_CID,
          contentDisposition: 'inline',
        },
      ],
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
