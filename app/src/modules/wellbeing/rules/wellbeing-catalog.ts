import {
  WellbeingDimension,
  WellbeingLevel,
  WellbeingScale,
} from '../../../common/enums/index.js';

/**
 * Indicators of the functional design (F7 step 1 and section 8.1), the same
 * four the tracking form shows. A database CHECK keeps the same list.
 */
export const WELLBEING_INDICATOR_KEYS = [
  'PHYSICAL_HEALTH',
  'EMOTIONAL_SOCIAL',
  'GOALS_MOTIVATION',
  'ACTION_PLAN',
] as const;

export type WellbeingIndicatorKey = (typeof WELLBEING_INDICATOR_KEYS)[number];

const DIMENSION_OF_INDICATOR: Record<
  WellbeingIndicatorKey,
  WellbeingDimension
> = {
  PHYSICAL_HEALTH: WellbeingDimension.WELLBEING,
  EMOTIONAL_SOCIAL: WellbeingDimension.WELLBEING,
  GOALS_MOTIVATION: WellbeingDimension.LIFE_PROJECT,
  ACTION_PLAN: WellbeingDimension.LIFE_PROJECT,
};

/** Limits of the NUMERIC scale (integers only). */
export const NUMERIC_SCALE_MIN = 1;
export const NUMERIC_SCALE_MAX = 5;

/** Same limit as the observations of the tracking form. */
export const WELLBEING_NOTES_MAX_LENGTH = 1000;

const LEVELS: readonly string[] = Object.values(WellbeingLevel);

/** Whether the indicator belongs to the dimension it was sent with. */
export function belongsToDimension(
  indicator: WellbeingIndicatorKey,
  dimension: WellbeingDimension,
): boolean {
  return DIMENSION_OF_INDICATOR[indicator] === dimension;
}

/** Whether a value is valid in a scale: a level, or an integer from 1 to 5. */
export function isValueOfScale(
  scale: WellbeingScale,
  value: string | number,
): boolean {
  if (scale === WellbeingScale.LEVEL) {
    return typeof value === 'string' && LEVELS.includes(value);
  }
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= NUMERIC_SCALE_MIN &&
    value <= NUMERIC_SCALE_MAX
  );
}

/** Text kept in the `value` column for a value already checked. */
export function toStoredValue(value: string | number): string {
  return String(value);
}

/**
 * Value as the API returns it: a number on the NUMERIC scale, the stored text
 * otherwise. Rows without a scale (written before HU-12) keep their text.
 */
export function toRatingValue(
  scale: WellbeingScale | null,
  stored: string,
): string | number {
  return scale === WellbeingScale.NUMERIC ? Number(stored) : stored;
}

/**
 * Whether a text has control characters other than tab and line breaks.
 * Observations are plain text typed by a person.
 */
export function hasControlCharacters(text: string): boolean {
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    const allowed = code === 0x09 || code === 0x0a || code === 0x0d;
    if (!allowed && (code < 0x20 || code === 0x7f)) return true;
  }
  return false;
}
