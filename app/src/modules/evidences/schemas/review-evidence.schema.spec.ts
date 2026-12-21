import { describe, expect, it } from 'vitest';
import { reviewEvidenceSchema } from './review-evidence.schema.js';

describe('reviewEvidenceSchema', () => {
  it('accepts an approval without a comment', () => {
    expect(reviewEvidenceSchema.safeParse({ status: 'ACCEPTED' }).success).toBe(
      true,
    );
  });

  it('requires a comment to reject', () => {
    const result = reviewEvidenceSchema.safeParse({ status: 'REJECTED' });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({
      path: ['comment'],
      message: 'A rejection requires a comment.',
    });
  });

  it('refuses a blank comment and unknown fields', () => {
    expect(
      reviewEvidenceSchema.safeParse({ status: 'REJECTED', comment: '  ' })
        .success,
    ).toBe(false);
    expect(
      reviewEvidenceSchema.safeParse({ status: 'ACCEPTED', role: 'ADMIN' })
        .success,
    ).toBe(false);
  });
});
