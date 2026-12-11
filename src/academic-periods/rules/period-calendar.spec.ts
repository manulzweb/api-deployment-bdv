import { describe, expect, it } from 'vitest';
import type { PeriodCalendar } from '../academic-periods.types.js';
import { assertCoherentCalendar } from './period-calendar.js';

const day = (date: string) => new Date(`2027-${date}`);

const valid: PeriodCalendar = {
  fechaInicio: day('01-15'),
  fechaFin: day('06-30'),
  fechaCierre: day('06-30'),
  ventanasCargaCortes: [{ fechaInicio: day('01-15'), fechaFin: day('06-30') }],
  ventanasAutorreportes: [],
};

describe('assertCoherentCalendar', () => {
  it('accepts windows and a deadline on the limits of the period', () => {
    expect(() => assertCoherentCalendar(valid)).not.toThrow();
  });

  it.each<[string, Partial<PeriodCalendar>]>([
    ['an end before the start', { fechaFin: day('01-01') }],
    ['a deadline on the start', { fechaCierre: day('01-15') }],
    ['a deadline after the end', { fechaCierre: day('07-01') }],
    [
      'a window that ends before it starts',
      {
        ventanasCargaCortes: [
          { fechaInicio: day('03-02'), fechaFin: day('03-01') },
        ],
      },
    ],
    [
      'a window outside the period',
      {
        ventanasAutorreportes: [
          { fechaInicio: day('06-01'), fechaFin: day('07-01') },
        ],
      },
    ],
  ])('rejects %s', (_case, changes) => {
    expect(() => assertCoherentCalendar({ ...valid, ...changes })).toThrow();
  });
});
