import { toPage } from './to-page.js';

describe('toPage', () => {
  it('builds the metadata of a middle page', () => {
    expect(toPage(['a', 'b'], 5, { page: 2, limit: 2 }).meta).toEqual({
      page: 2,
      limit: 2,
      total: 5,
      totalPages: 3,
      hasNext: true,
      hasPrev: true,
    });
  });

  it('marks the last page and an empty result', () => {
    expect(toPage(['e'], 5, { page: 3, limit: 2 }).meta.hasNext).toBe(false);
    expect(toPage([], 0, { page: 1, limit: 20 }).meta).toMatchObject({
      totalPages: 0,
      hasNext: false,
      hasPrev: false,
    });
  });
});
