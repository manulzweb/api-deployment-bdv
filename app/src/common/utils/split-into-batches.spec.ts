import { expect, it } from 'vitest';
import { splitIntoBatches } from './split-into-batches.js';

it('splits in order and leaves the rest in the last batch', () => {
  expect(splitIntoBatches([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  expect(splitIntoBatches([], 2)).toEqual([]);
});
