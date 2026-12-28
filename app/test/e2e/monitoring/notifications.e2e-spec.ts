import { Role } from '../../../src/common/enums/index.js';
import { ConfigModule } from '@nestjs/config';
import { MailService } from '../../../src/modules/mail/mail.service.js';
import { NotificationsModule } from '../../../src/modules/notifications/notifications.module.js';
import { DeadlineRecipientDao } from '../../../src/modules/notifications/dao/deadline-recipient.dao.js';
import { AcademicPeriodsModule } from '../../../src/modules/academic-periods/academic-periods.module.js';
import { TestApi, type ApiSession } from '../../helpers/test-api.js';

describe('Period deadline notifications (e2e)', () => {
  let api: TestApi;
  let admin: ApiSession;
  const sendPeriodDeadlinesEmail = vi.fn().mockResolvedValue(undefined);
  const recipients = [
    { email: 'first@example.com', name: 'First Operator', iesId: 'ies-1' },
    { email: 'second@example.com', name: 'Second Operator', iesId: 'ies-2' },
  ];

  beforeAll(async () => {
    api = await TestApi.start(
      [
        ConfigModule.forRoot({ isGlobal: true }),
        AcademicPeriodsModule,
        NotificationsModule,
      ],
      (builder) => {
        builder.overrideProvider(DeadlineRecipientDao).useValue({
          findActiveOperators: async () => recipients,
        });
        builder.overrideProvider(MailService).useValue({
          sendPeriodDeadlinesEmail,
        });
      },
    );
    admin = await api.signInAs(Role.ADMIN);
  });

  afterAll(() => api?.close());

  it('emails each active operator when a period opens and keeps the response successful after a mail failure', async () => {
    const first = await admin
      .post('/academic-periods', {
        code: 'NOTICE-2027-1',
        startDate: '2027-01-15',
        endDate: '2027-06-10T23:59:59Z',
        gradeDeadline: '2027-06-15',
        gradeCutoffWindows: [
          {
            name: 'First cutoff',
            startDate: '2027-02-01',
            endDate: '2027-03-01',
          },
        ],
      })
      .expect(201);

    await admin.post(`/academic-periods/${first.body.id}/open`).expect(200);
    await vi.waitFor(() =>
      expect(sendPeriodDeadlinesEmail).toHaveBeenCalledTimes(2),
    );
    expect(sendPeriodDeadlinesEmail).toHaveBeenCalledWith(
      'first@example.com',
      'First Operator',
      expect.objectContaining({ periodCode: 'NOTICE-2027-1' }),
    );
    expect(sendPeriodDeadlinesEmail).toHaveBeenCalledWith(
      'second@example.com',
      'Second Operator',
      expect.objectContaining({ periodCode: 'NOTICE-2027-1' }),
    );

    sendPeriodDeadlinesEmail.mockRejectedValueOnce(
      new Error('SMTP unavailable'),
    );
    const second = await admin
      .post('/academic-periods', {
        code: 'NOTICE-2027-2',
        startDate: '2027-01-15',
        endDate: '2027-06-10T23:59:59Z',
        gradeDeadline: '2027-06-15',
      })
      .expect(201);
    await admin.post(`/academic-periods/${second.body.id}/open`).expect(200);
    await vi.waitFor(() =>
      expect(sendPeriodDeadlinesEmail).toHaveBeenCalledTimes(4),
    );
  });
});
