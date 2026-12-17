import { stripTrailingSlashes } from './strip-trailing-slashes.js';

describe('stripTrailingSlashes', () => {
  it.each([
    ['https://app.test', 'https://app.test'],
    ['https://app.test/', 'https://app.test'],
    ['https://app.test/base///', 'https://app.test/base'],
    ['///', ''],
    ['', ''],
  ])('turns "%s" into "%s"', (url, expected) => {
    expect(stripTrailingSlashes(url)).toBe(expected);
  });
});
