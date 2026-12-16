import { PeriodDeadlineNotifier } from './period-deadline-notifier.js';

describe('PeriodDeadlineNotifier', () => {
  const period = {
    code: '2026-1',
    gradeDeadline: new Date('2026-12-14T17:30:00.000Z'),
    gradeCutoffWindows: [
      {
        cutoffOrder: 1,
        startDate: new Date('2026-02-01T05:00:00.000Z'),
        endDate: new Date('2026-03-01T04:59:00.000Z'),
      },
    ],
  };

  function createNotifier(
    operators: { email: string; name: string; iesId: string }[],
    send: (email: string) => Promise<void> = async () => undefined,
  ) {
    const findOne = vi.fn().mockResolvedValue(period);
    const mail = {
      sendPeriodDeadlinesEmail: vi.fn((email: string) => send(email)),
    };
    const notifier = new PeriodDeadlineNotifier(
      { subscribe: vi.fn() },
      { findOne } as never,
      { findActiveOperators: vi.fn().mockResolvedValue(operators) },
      mail as never,
    );
    return { notifier, mail, findOne };
  }

  it('sends the cutoff windows and ordinary deadline to each operator', async () => {
    const { notifier, mail } = createNotifier([
      { email: 'operator@example.com', name: 'Operator', iesId: 'ies-1' },
    ]);

    await notifier.notify({
      periodId: 'period-1',
      code: '2026-1',
      userId: 'u',
      openedAt: new Date(),
    });

    expect(mail.sendPeriodDeadlinesEmail).toHaveBeenCalledWith(
      'operator@example.com',
      'Operator',
      expect.objectContaining({
        periodCode: '2026-1',
        windows: period.gradeCutoffWindows,
        gradeDeadline: period.gradeDeadline,
      }),
    );
  });

  it('sends the ordinary deadline when there are no cutoff windows', async () => {
    const { notifier, mail, findOne } = createNotifier([
      { email: 'operator@example.com', name: 'Operator', iesId: 'ies-1' },
    ]);
    findOne.mockResolvedValue({
      ...period,
      gradeCutoffWindows: [],
    } as never);

    await notifier.notify({
      periodId: 'period-1',
      code: '2026-1',
      userId: 'u',
      openedAt: new Date(),
    });

    expect(mail.sendPeriodDeadlinesEmail).toHaveBeenCalledOnce();
  });

  it('does not send when no operators are found', async () => {
    const { notifier, mail } = createNotifier([]);
    await notifier.notify({
      periodId: 'period-1',
      code: '2026-1',
      userId: 'u',
      openedAt: new Date(),
    });
    expect(mail.sendPeriodDeadlinesEmail).not.toHaveBeenCalled();
  });

  it('continues after one email fails', async () => {
    const { notifier, mail } = createNotifier(
      [
        { email: 'first@example.com', name: 'First', iesId: 'ies-1' },
        { email: 'second@example.com', name: 'Second', iesId: 'ies-2' },
      ],
      async (email) => {
        if (email === 'first@example.com') throw new Error('SMTP unavailable');
      },
    );
    await expect(
      notifier.notify({
        periodId: 'period-1',
        code: '2026-1',
        userId: 'u',
        openedAt: new Date(),
      }),
    ).resolves.toBeUndefined();
    expect(mail.sendPeriodDeadlinesEmail).toHaveBeenCalledTimes(2);
  });
});
