import { z } from 'zod';

const MAX_GRADE_VALUE = 999.99;
const MAX_PERCENT = 100;

const hasTwoDecimalsAtMost = (value: number): boolean =>
  Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;

const decimalSchema = (min: number, max: number) =>
  z.number().min(min).max(max).refine(hasTwoDecimalsAtMost, {
    message: 'Must have at most two decimals.',
  });

export const gradeInputValueSchema = decimalSchema(0, MAX_GRADE_VALUE);
export const percentInputValueSchema = decimalSchema(0, MAX_PERCENT);
