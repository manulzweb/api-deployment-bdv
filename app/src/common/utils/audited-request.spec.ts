import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  describeChange,
  readEntityId,
  readReason,
  readSourceIp,
  readStudentId,
  type AuditedRequest,
} from './audited-request.js';

const requestWith = (parts: Partial<AuditedRequest>): AuditedRequest =>
  ({ headers: {}, params: {}, ...parts }) as AuditedRequest;

describe('audited request', () => {
  it('reads the reason, which may be required', () => {
    expect(readReason({ reason: '  Yearly adjustment ' })).toBe(
      'Yearly adjustment',
    );
    expect(readReason({})).toBeNull();
    expect(() => readReason({}, true)).toThrow(BadRequestException);
    expect(() => readReason({ reason: 'abc' }, true)).toThrow(
      BadRequestException,
    );
    expect(() => readReason({ reason: 3 })).toThrow(BadRequestException);
  });

  it('takes the entity id from the route, the body or the result', () => {
    expect(readEntityId(requestWith({ params: { id: 'a' } }))).toBe('a');
    expect(readEntityId(requestWith({ body: { entityId: 'b' } }))).toBe('b');
    expect(readEntityId(requestWith({}), { id: 'c' })).toBe('c');
    expect(readEntityId(requestWith({}))).toBeNull();
  });

  it('finds the student in the body, the route or the result', () => {
    expect(readStudentId(requestWith({}), { studentId: 's-1' })).toBe('s-1');
  });

  it('uses the resolved address instead of raw forwarding headers', () => {
    const request = requestWith({
      ip: '10.0.0.2',
      headers: { 'x-forwarded-for': '10.0.0.1, 10.0.0.2' },
    });
    expect(readSourceIp(request)).toBe('10.0.0.2');
  });

  it('summarizes the body and the result', () => {
    expect(
      describeChange({ status: 'ACTIVE' }, { id: '1', status: 'ACTIVE', x: 1 }),
    ).toEqual({
      body: { status: 'ACTIVE' },
      result: { id: '1', status: 'ACTIVE' },
    });
    expect(describeChange({}, [1, 2])).toEqual({
      result: { type: 'list', total: 2 },
    });
    expect(describeChange(undefined, null)).toBeUndefined();
  });
});
