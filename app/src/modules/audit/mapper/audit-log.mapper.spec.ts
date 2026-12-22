import { AuditAction } from '../../../generated/prisma/enums.js';
import { auditLogPageSchema } from '../schemas/audit-log-page.schema.js';
import { AuditLogMapper } from './audit-log.mapper.js';

describe('AuditLogMapper', () => {
  it('maps a page of rows to the response schema', () => {
    const response = AuditLogMapper.toPageResponse({
      data: [
        {
          id: 'a1',
          userId: 'u1',
          userRole: 'ADMIN',
          iesId: null,
          action: AuditAction.UPDATE,
          entity: 'ies',
          entityId: 'ies-1',
          studentId: null,
          oldValue: { name: 'Old' },
          newValue: { name: 'New' },
          reason: 'Correction',
          sourceIp: '127.0.0.1',
          createdAt: new Date('2027-01-15T10:00:00.000Z'),
        },
      ],
      meta: {
        page: 1,
        limit: 20,
        total: 1,
        totalPages: 1,
        hasNext: false,
        hasPrev: false,
      },
    });

    expect(response.data[0].createdAt).toBe('2027-01-15T10:00:00.000Z');
    expect(auditLogPageSchema.parse(response)).toEqual(response);
  });
});
