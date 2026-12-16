import { IesStatus } from '../../../common/enums/index.js';
import { iesResponseSchema } from '../schemas/ies-response.schema.js';
import { IesMapper } from './ies.mapper.js';

describe('IesMapper', () => {
  it('returns a body that matches the response schema', () => {
    const at = new Date('2027-01-15T10:00:00.000Z');
    const response = IesMapper.toResponse({
      id: 'ies-1',
      name: 'Test University',
      taxId: '890102257-3',
      contactInfo: null,
      status: IesStatus.DRAFT,
      createdAt: at,
      updatedAt: at,
    });

    expect(response.createdAt).toBe('2027-01-15T10:00:00.000Z');
    expect(iesResponseSchema.parse(response)).toEqual(response);
  });
});
