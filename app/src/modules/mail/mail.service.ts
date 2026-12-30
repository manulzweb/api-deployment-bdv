import { Injectable } from '@nestjs/common';
import { MailerService } from '@nestjs-modules/mailer';
import { fileURLToPath } from 'node:url';
import {
  INVITATION_LINK_TTL_HOURS,
  RESET_LINK_TTL_MINUTES,
} from '../../config/password-reset.js';
import { REPORT_FILE_TTL_HOURS } from '../../config/report-exports.js';
import { formatDeadlineDate } from './deadline-date.formatter.js';

/**
 * Logo embedded inline (CID) so mail clients show it without loading remote
 * images. Resolved relative to this file: works from src/ (dev, tests) and from
 * dist/ (nest-cli.json copies src/images as assets).
 */
const LOGO_ALCALDIA_PATH = fileURLToPath(
  new URL('../../images/logo_alcaldia.png', import.meta.url),
);
const LOGO_ALCALDIA_CID = 'logo-alcaldia';

/** Fixed texts of an email that carries a password link. */
interface LinkEmailContent {
  subject: string;
  reason: string;
  /** What the link is for, e.g. "elegir una nueva contraseña". */
  goal: string;
  validity: string;
  button: string;
  ignore: string;
}

export interface PeriodDeadlinesEmail {
  periodCode: string;
  windows: readonly PeriodDeadlineWindow[];
  gradeDeadline: Date;
}

interface PeriodDeadlineWindow {
  name?: string;
  cutoffOrder?: number;
  startDate: Date;
  endDate: Date;
}

export interface AlertNoticeEmail {
  studentName: string;
  alertLabel: string;
}

export interface SelfReportReminderEmail {
  windowName: string;
  endDate: Date;
}

const MAIL_ATTEMPTS = 3;
/** Wait before the second attempt; the third one waits four times as long. */
const MAIL_RETRY_MS = 1_000;

function isRejection(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'responseCode' in error
      ? error.responseCode
      : undefined;
  return typeof code === 'number' && code >= 500;
}

@Injectable()
export class MailService {
  constructor(private readonly mailerService: MailerService) {}

  async sendPasswordRecoveryEmail(
    email: string,
    name: string,
    resetUrl: string,
  ): Promise<void> {
    await this.sendLinkEmail(email, name, resetUrl, {
      subject: 'Recupera tu contraseña - Beca de tu Vida',
      reason:
        'Recibimos una solicitud para restablecer tu contraseña en la plataforma Beca de tu Vida.',
      goal: 'elegir una nueva contraseña',
      validity: `${RESET_LINK_TTL_MINUTES} minutos`,
      button: 'Restablecer contraseña',
      ignore:
        'Si no pediste este cambio, ignora este mensaje. Tu contraseña actual sigue siendo válida.',
    });
  }

  /** Invites a new account (HU-21) to choose its first password. */
  async sendAccountInvitationEmail(
    email: string,
    name: string,
    setupUrl: string,
  ): Promise<void> {
    await this.sendLinkEmail(email, name, setupUrl, {
      subject: 'Tu cuenta - Beca de tu Vida',
      reason:
        'Un administrador creó una cuenta para ti en la plataforma Beca de tu Vida.',
      goal: 'elegir tu contraseña',
      validity: `${INVITATION_LINK_TTL_HOURS} horas`,
      button: 'Elegir contraseña',
      ignore:
        'Si no esperabas esta cuenta, ignora este mensaje y avisa al administrador del programa.',
    });
  }

  /** Notifies an IES operator of a period's grade submission dates. */
  async sendPeriodDeadlinesEmail(
    email: string,
    name: string,
    { periodCode, windows, gradeDeadline }: PeriodDeadlinesEmail,
  ): Promise<void> {
    const safeName = escapeHtml(name);
    const safePeriodCode = escapeHtml(periodCode);
    const formattedWindows = windows.map((window, index) => {
      const label = window.name ?? `Corte ${window.cutoffOrder ?? index + 1}`;
      return {
        label,
        start: formatDeadlineDate(window.startDate),
        end: formatDeadlineDate(window.endDate),
      };
    });
    const deadline = formatDeadlineDate(gradeDeadline);
    const cutoffText =
      formattedWindows.length > 0
        ? formattedWindows
            .map(({ label, start, end }) => `${label}: del ${start} al ${end}`)
            .join('\n')
        : 'No hay fechas de corte configuradas.';
    const cutoffHtml =
      formattedWindows.length > 0
        ? `<ul>${formattedWindows.map(({ label, start, end }) => `<li><strong>${escapeHtml(label)}</strong>: del ${start} al ${end}</li>`).join('')}</ul>`
        : '<p>No hay fechas de corte configuradas.</p>';

    await this.send({
      to: email,
      subject: `Fechas de notas del periodo académico ${periodCode}`,
      text: [
        `Hola, ${name}.`,
        '',
        `El periodo académico ${periodCode} está abierto.`,
        'Fechas de los cortes:',
        cutoffText,
        `Fecha límite ordinaria para reportar notas: ${deadline}`,
      ].join('\n'),
      html: renderEmailLayout(
        `<h2 style="margin-top: 0; color: #0f4c81;">Beca de tu Vida</h2>
         <p>Hola, <strong>${safeName}</strong>.</p>
         <p>El periodo académico <strong>${safePeriodCode}</strong> está abierto.</p>
         <p>Fechas de los cortes:</p>
         ${cutoffHtml}
         <p>Fecha límite ordinaria para reportar notas: <strong>${deadline}</strong></p>`,
      ),
      attachments: [logoAttachment()],
    });
  }

  /**
   * Tells an operator or administrator that the system raised an alert. The
   * reason stays in the platform: it may describe the student's wellbeing.
   */
  async sendAlertNoticeEmail(
    email: string,
    name: string,
    { studentName, alertLabel }: AlertNoticeEmail,
  ): Promise<void> {
    await this.sendNoticeEmail(email, name, {
      subject: `Nueva alerta: ${alertLabel} - Beca de tu Vida`,
      lines: [
        `Se generó una alerta de ${alertLabel} para ${studentName}.`,
        'Ingresa a la plataforma para revisarla y registrar las acciones de seguimiento.',
      ],
    });
  }

  /** Reminds a student of a self-report window that is open. */
  async sendSelfReportReminderEmail(
    email: string,
    name: string,
    { windowName, endDate }: SelfReportReminderEmail,
  ): Promise<void> {
    await this.sendNoticeEmail(email, name, {
      subject: `Autorreporte ${windowName} disponible - Beca de tu Vida`,
      lines: [
        `El autorreporte "${windowName}" está esperando tus respuestas.`,
        `Cierra el ${formatDeadlineDate(endDate)}.`,
      ],
    });
  }

  /**
   * A mail server that fails for a moment does not lose the email. A rejection
   * (SMTP 5xx) would repeat, so it is not tried again.
   */
  private async send(
    message: Parameters<MailerService['sendMail']>[0],
  ): Promise<void> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        await this.mailerService.sendMail(message);
        return;
      } catch (error) {
        if (attempt >= MAIL_ATTEMPTS || isRejection(error)) throw error;
        const wait = MAIL_RETRY_MS * 4 ** (attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
    }
  }

  /** Plain notice: a greeting and a few paragraphs, without links. */
  private async sendNoticeEmail(
    email: string,
    name: string,
    { subject, lines }: { subject: string; lines: string[] },
  ): Promise<void> {
    await this.send({
      to: email,
      subject,
      text: [`Hola, ${name}.`, '', ...lines].join('\n'),
      html: renderEmailLayout(
        `<h2 style="margin-top: 0; color: #0f4c81;">Beca de tu Vida</h2>
         <p>Hola, <strong>${escapeHtml(name)}</strong>.</p>
         ${lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('')}`,
      ),
      attachments: [logoAttachment()],
    });
  }

  /** Tells the requester that a report export is ready, with a link to it. */
  async sendReportReadyEmail(
    email: string,
    name: string,
    link: string,
  ): Promise<void> {
    await this.send({
      to: email,
      subject: 'Beca de tu Vida · Reporte listo',
      text: [
        `Hola, ${name}.`,
        '',
        `Ingresa y descarga tu reporte antes de ${REPORT_FILE_TTL_HOURS} horas: ${link}`,
      ].join('\n'),
      html: renderEmailLayout(
        `<h2 style="margin-top: 0; color: #0f4c81;">Beca de tu Vida</h2>
         <p>Hola, <strong>${escapeHtml(name)}</strong>.</p>
         <p>Tu reporte está listo. Ingresa y descárgalo antes de ${REPORT_FILE_TTL_HOURS} horas.</p>
         <p><a href="${escapeHtml(link)}">Abrir el reporte</a></p>`,
      ),
      attachments: [logoAttachment()],
    });
  }

  /** Tells the requester their report could not be generated (BDV-020). */
  async sendReportFailedEmail(
    email: string,
    name: string,
    link: string,
  ): Promise<void> {
    await this.send({
      to: email,
      subject: 'Beca de tu Vida · No se pudo generar el reporte',
      text: [
        `Hola, ${name}.`,
        '',
        `No se pudo generar tu reporte. Ingresa y solicítalo de nuevo: ${link}`,
      ].join('\n'),
      html: renderEmailLayout(
        `<h2 style="margin-top: 0; color: #0f4c81;">Beca de tu Vida</h2>
         <p>Hola, <strong>${escapeHtml(name)}</strong>.</p>
         <p>No se pudo generar tu reporte. Ingresa y solicítalo de nuevo.</p>
         <p><a href="${escapeHtml(link)}">Abrir el reporte</a></p>`,
      ),
      attachments: [logoAttachment()],
    });
  }

  /** Email with a single-use link to choose a password. */
  private async sendLinkEmail(
    email: string,
    name: string,
    url: string,
    content: LinkEmailContent,
  ): Promise<void> {
    const safeName = escapeHtml(name);
    // Better Auth already percent-encodes the callbackURL: encoding it again
    // (%3A -> %253A) breaks the link. Only HTML-escape it for the markup.
    const safeUrl = escapeHtml(url);

    await this.send({
      to: email,
      subject: content.subject,
      text: [
        `Hola, ${name}.`,
        '',
        content.reason,
        `Para ${content.goal}, abre este enlace (vence en ${content.validity} y solo sirve una vez):`,
        url,
        '',
        content.ignore,
      ].join('\n'),
      html: renderEmailLayout(
        `<h2 style="margin-top: 0; color: #0f4c81;">Beca de tu Vida</h2>
         <p>Hola, <strong>${safeName}</strong>.</p>
         <p>${content.reason}</p>
         <p>Haz clic en el botón para ${content.goal}. Por tu seguridad, este enlace vence en <strong>${content.validity}</strong> y solo sirve una vez.</p>
         <p style="margin: 28px 0;">
           <a href="${safeUrl}" style="display:inline-block;padding:12px 20px;background:#0f4c81;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;">
             ${content.button}
           </a>
         </p>
         <p style="font-size: 13px; color: #4b5563;">Si el botón no funciona, copia y pega este enlace en tu navegador:</p>
         <p style="font-size: 13px; word-break: break-all; color: #0f4c81;">${safeUrl}</p>
         <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 20px 0;" />
         <p style="margin-bottom: 0; font-size: 12px; color: #6b7280;">
           ${content.ignore}
         </p>`,
      ),
      attachments: [logoAttachment()],
    });
  }
}

function renderEmailLayout(content: string): string {
  return `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1f2937;">
          <div style="padding: 24px; border: 1px solid #e5e7eb; border-radius: 8px;">
            <div style="text-align: center; margin-bottom: 16px;">
              <img src="cid:${LOGO_ALCALDIA_CID}" alt="Alcaldía de Barranquilla" width="180" style="display:inline-block;width:180px;max-width:100%;height:auto;border:0;" />
            </div>
            ${content}
          </div>
        </div>
      `;
}

function logoAttachment() {
  return {
    filename: 'logo_alcaldia.png',
    path: LOGO_ALCALDIA_PATH,
    cid: LOGO_ALCALDIA_CID,
    contentDisposition: 'inline' as const,
  };
}

/** Escapes untrusted values before inserting them into email HTML. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
