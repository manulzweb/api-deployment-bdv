import { MailService } from './mail.service.js';

describe('MailService period deadline email', () => {
  it('escapes every dynamic HTML value', async () => {
    const mailerService = { sendMail: vi.fn().mockResolvedValue(undefined) };
    const mail = new MailService(mailerService as never);

    await mail.sendPeriodDeadlinesEmail(
      'operator@example.com',
      '<Operator & Co>',
      {
        periodCode: '2026 <script>',
        windows: [
          {
            name: `Cutoff "1" & 'first'`,
            startDate: new Date('2026-12-14T17:30:00.000Z'),
            endDate: new Date('2026-12-15T17:30:00.000Z'),
          },
        ],
        gradeDeadline: new Date('2026-12-20T17:30:00.000Z'),
      },
    );

    const message = mailerService.sendMail.mock.calls[0]?.[0] as {
      html: string;
      text: string;
    };
    expect(message.html).toContain('&lt;Operator &amp; Co&gt;');
    expect(message.html).toContain('2026 &lt;script&gt;');
    expect(message.html).toContain(
      'Cutoff &quot;1&quot; &amp; &#39;first&#39;',
    );
    expect(message.html).not.toContain('<script>');
    expect(message.text).toContain('2026 <script>');
    expect(message.text).toContain(`Cutoff "1" & 'first'`);
  });

  it('provides a fallback label for an unnamed cutoff', async () => {
    const mailerService = { sendMail: vi.fn().mockResolvedValue(undefined) };
    const mail = new MailService(mailerService as never);
    await mail.sendPeriodDeadlinesEmail('operator@example.com', 'Operator', {
      periodCode: '2026-1',
      windows: [
        {
          startDate: new Date('2026-12-14T17:30:00.000Z'),
          endDate: new Date('2026-12-15T17:30:00.000Z'),
        },
      ],
      gradeDeadline: new Date('2026-12-20T17:30:00.000Z'),
    });

    const message = mailerService.sendMail.mock.calls[0]?.[0] as {
      html: string;
    };
    expect(message.html).toContain('Corte 1');
  });
});

describe('MailService report ready email', () => {
  it('sends the link and escapes the name in the HTML', async () => {
    const mailerService = { sendMail: vi.fn().mockResolvedValue(undefined) };
    const mail = new MailService(mailerService as never);

    await mail.sendReportReadyEmail(
      'admin@example.com',
      'Ana <b>',
      'https://app.example.com/reports/exports/export-1',
    );

    const message = mailerService.sendMail.mock.calls[0]?.[0] as {
      to: string;
      text: string;
      html: string;
    };
    expect(message.to).toBe('admin@example.com');
    expect(message.text).toContain(
      'https://app.example.com/reports/exports/export-1',
    );
    expect(message.html).toContain('Ana &lt;b&gt;');
    expect(message.html).not.toContain('Ana <b>');
  });
});

describe('MailService report failed email', () => {
  it('tells the requester to ask again and escapes the name', async () => {
    const mailerService = { sendMail: vi.fn().mockResolvedValue(undefined) };
    const mail = new MailService(mailerService as never);

    await mail.sendReportFailedEmail(
      'admin@example.com',
      'Ana <b>',
      'https://app.example.com/reports/exports/export-1',
    );

    const message = mailerService.sendMail.mock.calls[0]?.[0] as {
      subject: string;
      text: string;
      html: string;
    };
    expect(message.subject).toBe(
      'Beca de tu Vida · No se pudo generar el reporte',
    );
    expect(message.text).toContain('solicítalo de nuevo');
    expect(message.html).toContain('Ana &lt;b&gt;');
  });
});

describe('MailService link emails', () => {
  const resetUrl =
    'http://localhost:3000/api/v1/auth/reset-password/tok123?callbackURL=http%3A%2F%2Flocalhost%3A5173%2Freset-password';

  async function sendRecovery(url: string) {
    const mailerService = { sendMail: vi.fn().mockResolvedValue(undefined) };
    const mail = new MailService(mailerService as never);
    await mail.sendPasswordRecoveryEmail('user@example.com', 'Ana', url);
    return mailerService.sendMail.mock.calls[0]?.[0] as {
      html: string;
      text: string;
    };
  }

  it('keeps an already encoded callbackURL untouched in text and href', async () => {
    const message = await sendRecovery(resetUrl);

    expect(message.text).toContain(resetUrl);
    expect(message.html).toContain(`href="${resetUrl}"`);
    expect(message.text).not.toContain('%25');
    expect(message.html).not.toContain('%25');
  });

  it('escapes HTML characters in the href without percent-encoding', async () => {
    const message = await sendRecovery('https://app.example.com/x?a="b"&c=<d>');

    expect(message.html).toContain(
      'href="https://app.example.com/x?a=&quot;b&quot;&amp;c=&lt;d&gt;"',
    );
    expect(message.html).not.toContain('<d>');
    expect(message.html).not.toContain('%25');
    expect(message.text).toContain('https://app.example.com/x?a="b"&c=<d>');
  });

  it('keeps the account invitation link untouched', async () => {
    const mailerService = { sendMail: vi.fn().mockResolvedValue(undefined) };
    const mail = new MailService(mailerService as never);
    await mail.sendAccountInvitationEmail('u@example.com', 'Ana', resetUrl);

    const message = mailerService.sendMail.mock.calls[0]?.[0] as {
      html: string;
      text: string;
    };
    expect(message.text).toContain(resetUrl);
    expect(message.html).toContain(`href="${resetUrl}"`);
  });
});

describe('MailService retries', () => {
  const send = (mail: MailService) =>
    mail.sendReportReadyEmail('op@example.com', 'Op', 'https://example.com/r');

  it('tries again when the server fails for a moment', async () => {
    vi.useFakeTimers();
    const sendMail = vi
      .fn()
      .mockRejectedValueOnce(new Error('Connection timeout'))
      .mockResolvedValue(undefined);

    const sent = send(new MailService({ sendMail } as never));
    await vi.runAllTimersAsync();

    await expect(sent).resolves.toBeUndefined();
    expect(sendMail).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('gives up after three attempts', async () => {
    vi.useFakeTimers();
    const sendMail = vi.fn().mockRejectedValue(new Error('down'));

    const failed = expect(
      send(new MailService({ sendMail } as never)),
    ).rejects.toThrow('down');
    await vi.runAllTimersAsync();

    await failed;
    expect(sendMail).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });

  it('does not repeat a message the server rejected', async () => {
    const rejected = Object.assign(new Error('No such user'), {
      responseCode: 550,
    });
    const sendMail = vi.fn().mockRejectedValue(rejected);

    await expect(send(new MailService({ sendMail } as never))).rejects.toThrow(
      'No such user',
    );
    expect(sendMail).toHaveBeenCalledTimes(1);
  });
});

describe('MailService language', () => {
  const english =
    /\b(Hello|Sign in|password|report|alert|open|closes|deadline)\b/i;
  const link = 'https://example.com/x';
  const date = new Date('2026-12-14T17:30:00.000Z');

  it('writes every email in Spanish', async () => {
    const sendMail = vi.fn().mockResolvedValue(undefined);
    const mail = new MailService({ sendMail } as never);

    await mail.sendPasswordRecoveryEmail('a@example.com', 'Ana', link);
    await mail.sendAccountInvitationEmail('a@example.com', 'Ana', link);
    await mail.sendPeriodDeadlinesEmail('a@example.com', 'Ana', {
      periodCode: '2026-1',
      windows: [{ startDate: date, endDate: date }],
      gradeDeadline: date,
    });
    await mail.sendAlertNoticeEmail('a@example.com', 'Ana', {
      studentName: 'Luis',
      alertLabel: 'aumento del riesgo',
    });
    await mail.sendSelfReportReminderEmail('a@example.com', 'Ana', {
      windowName: 'Marzo',
      endDate: date,
    });
    await mail.sendReportReadyEmail('a@example.com', 'Ana', link);
    await mail.sendReportFailedEmail('a@example.com', 'Ana', link);

    expect(sendMail).toHaveBeenCalledTimes(7);
    for (const [message] of sendMail.mock.calls) {
      const { subject, text } = message as { subject: string; text: string };
      expect(`${subject}\n${text}`).toMatch(/Hola, Ana/);
      expect(`${subject}\n${text}`).not.toMatch(english);
    }
  });
});
