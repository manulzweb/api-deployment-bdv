import { describe, expect, it } from 'vitest';
import {
  WellbeingDimension,
  WellbeingScale,
} from '../../../common/enums/index.js';
import {
  WELLBEING_INDICATOR_KEYS,
  belongsToDimension,
  hasControlCharacters,
  isValueOfScale,
  toRatingValue,
  toStoredValue,
} from './wellbeing-catalog.js';

describe('wellbeing catalog', () => {
  it('has the four indicators of the design, two per dimension', () => {
    const byDimension = (dimension: WellbeingDimension) =>
      WELLBEING_INDICATOR_KEYS.filter((key) =>
        belongsToDimension(key, dimension),
      );
    expect(byDimension(WellbeingDimension.WELLBEING)).toEqual([
      'PHYSICAL_HEALTH',
      'EMOTIONAL_SOCIAL',
    ]);
    expect(byDimension(WellbeingDimension.LIFE_PROJECT)).toEqual([
      'GOALS_MOTIVATION',
      'ACTION_PLAN',
    ]);
  });

  it.each([
    [WellbeingScale.LEVEL, 'LOW', true],
    [WellbeingScale.LEVEL, 'HIGH', true],
    [WellbeingScale.LEVEL, 'high', false],
    [WellbeingScale.LEVEL, 'MODERATE', false],
    [WellbeingScale.LEVEL, 3, false],
    [WellbeingScale.NUMERIC, 1, true],
    [WellbeingScale.NUMERIC, 5, true],
    [WellbeingScale.NUMERIC, 0, false],
    [WellbeingScale.NUMERIC, 6, false],
    [WellbeingScale.NUMERIC, 2.5, false],
    [WellbeingScale.NUMERIC, '3', false],
    [WellbeingScale.NUMERIC, 'LOW', false],
  ] as const)('%s accepts %j: %s', (scale, value, expected) => {
    expect(isValueOfScale(scale, value)).toBe(expected);
  });

  it('stores values as text and reads NUMERIC values back as numbers', () => {
    expect(toStoredValue(4)).toBe('4');
    expect(toStoredValue('LOW')).toBe('LOW');
    expect(toRatingValue(WellbeingScale.NUMERIC, '4')).toBe(4);
    expect(toRatingValue(WellbeingScale.LEVEL, 'LOW')).toBe('LOW');
  });

  it('leaves the value of rows without a scale as it was stored', () => {
    expect(toRatingValue(null, 'HIGH')).toBe('HIGH');
    expect(toRatingValue(null, '4')).toBe('4');
  });

  it('allows tabs and line breaks but no other control character', () => {
    expect(hasControlCharacters('Line one\nLine two\r\n\tindented')).toBe(
      false,
    );
    expect(hasControlCharacters('Acentos: ñ, á, ü')).toBe(false);
    expect(hasControlCharacters('null\u0000byte')).toBe(true);
    expect(hasControlCharacters('bell\u0007')).toBe(true);
    expect(hasControlCharacters('delete\u007f')).toBe(true);
  });
});
