import { describe, expect, it, vi } from 'vitest';
import type { AcademicPeriod } from '../academic-periods/academic-periods.types.js';
import type { MailService } from '../mail/mail.service.js';
import { AlertNoticeService } from './alert-notice.service.js';
import type { NoticeDao } from './dao/notice.dao.js';

const NOW = new Date('2026-03-10T12:00:00.000Z');
const PERIOD = {
  id: 'period-1',
  selfReportWindows: [
    {
      name: 'March',
      startDate: new Date('2026-03-01T05:00:00.000Z'),
      endDate: new Date('2026-03-31T23:00:00.000Z'),
    },
  ],
} as unknown as AcademicPeriod;
const ALERT = { id: 'alert-1', alertType: 'RISK_INCREASE', studentName: 'Ana' };
const RECIPIENT = { email: 'op@example.com', name: 'Op' };

function setup() {
  const dao = {
    pendingAlerts: vi.fn().mockResolvedValue([ALERT]),
    claimAlert: vi.fn().mockResolvedValue(true),
    releaseAlert: vi.fn(),
    alertRecipients: vi.fn().mockResolvedValue([RECIPIENT]),
    reminderRecipients: vi
      .fn()
      .mockResolvedValue([{ ...RECIPIENT, beneficiaryId: 'student-1' }]),
    claimReminder: vi.fn().mockResolvedValue(true),
  };
  const mail = {
    sendAlertNoticeEmail: vi.fn().mockResolvedValue(undefined),
    sendSelfReportReminderEmail: vi.fn().mockResolvedValue(undefined),
  };
  const service = new AlertNoticeService(
    dao as unknown as NoticeDao,
    mail as unknown as MailService,
  );
  return { dao, mail, service };
}

describe('AlertNoticeService', () => {
  it('leaves an alert pending when its email reaches nobody', async () => {
    const { dao, mail, service } = setup();
    mail.sendAlertNoticeEmail.mockRejectedValue(new Error('down'));

    await service.announceAlerts('ies-a');

    expect(dao.releaseAlert).toHaveBeenCalledWith('ies-a', 'alert-1');
  });

  it('keeps an alert announced once someone receives it', async () => {
    const { dao, service } = setup();

    await service.announceAlerts('ies-a');

    expect(dao.releaseAlert).not.toHaveBeenCalled();
  });

  it('records a reminder only once it is sent, and retries later', async () => {
    const { dao, mail, service } = setup();
    mail.sendSelfReportReminderEmail.mockRejectedValueOnce(new Error('down'));
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });

    await service.remindSelfReports('ies-a', PERIOD, NOW);
    expect(dao.claimReminder).not.toHaveBeenCalled();

    // Not again at once: an address that keeps failing is not hammered.
    await service.remindSelfReports('ies-a', PERIOD, NOW);
    expect(mail.sendSelfReportReminderEmail).toHaveBeenCalledTimes(1);

    vi.setSystemTime(new Date(NOW.getTime() + 61 * 60_000));
    await service.remindSelfReports('ies-a', PERIOD, NOW);

    expect(mail.sendSelfReportReminderEmail).toHaveBeenCalledTimes(2);
    expect(dao.claimReminder).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});
