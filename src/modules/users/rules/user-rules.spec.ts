import { describe, expect, it } from 'vitest';
import { Role } from '../../../common/enums/index.js';
import {
  assertAnotherActiveAdmin,
  assertCoherentScope,
  assertNotSelf,
} from './user-rules.js';

describe('user rules', () => {
  it.each([
    [Role.IES_OPERATOR, 'ies-1'],
    [Role.ADMIN, null],
    [Role.SUPERVISOR, undefined],
  ])('accepts %s with iesId %s', (role, iesId) => {
    expect(() => assertCoherentScope(role, iesId)).not.toThrow();
  });

  it.each([
    [Role.IES_OPERATOR, null],
    [Role.IES_OPERATOR, undefined],
    [Role.ADMIN, 'ies-1'],
    [Role.SUPERVISOR, 'ies-1'],
  ])('rejects %s with iesId %s', (role, iesId) => {
    expect(() => assertCoherentScope(role, iesId)).toThrow();
  });

  it('rejects acting on yourself', () => {
    expect(() => assertNotSelf('a', 'a')).toThrow();
    expect(() => assertNotSelf('a', 'b')).not.toThrow();
  });

  it('needs another active administrator', () => {
    expect(() => assertAnotherActiveAdmin(0)).toThrow();
    expect(() => assertAnotherActiveAdmin(1)).not.toThrow();
  });
});
