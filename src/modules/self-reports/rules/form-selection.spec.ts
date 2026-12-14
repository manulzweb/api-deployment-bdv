import { ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { syntheticForm } from '../../../../test/fixtures/self-reports.js';
import {
  assertAnsweredCurrentForm,
  selectApplicableForm,
} from './form-selection.js';

describe('selectApplicableForm', () => {
  it('returns the single active version', () => {
    const form = syntheticForm();
    expect(selectApplicableForm([form])).toBe(form);
  });

  it('answers 409 without an active version', () => {
    expect(() => selectApplicableForm([])).toThrow(ConflictException);
  });

  it('answers 409 with several active versions instead of picking one', () => {
    const forms = [
      syntheticForm(),
      syntheticForm({ id: 'form-v2', version: 2 }),
    ];
    expect(() => selectApplicableForm(forms)).toThrow(ConflictException);
  });
});

describe('assertAnsweredCurrentForm', () => {
  it('accepts answers to the current version', () => {
    expect(() =>
      assertAnsweredCurrentForm(syntheticForm(), 'form-v1'),
    ).not.toThrow();
  });

  it('answers 409 when the student answered another version', () => {
    expect(() => assertAnsweredCurrentForm(syntheticForm(), 'form-v0')).toThrow(
      ConflictException,
    );
  });
});
