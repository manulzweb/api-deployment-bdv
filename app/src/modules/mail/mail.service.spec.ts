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
    expect(message.html).toContain('Cutoff 1');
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
    expect(message.subject).toBe('Beca de tu Vida · Report failed');
    expect(message.text).toContain('request it again');
    expect(message.html).toContain('Ana &lt;b&gt;');
  });
});
