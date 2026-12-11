import { BadRequestException } from '@nestjs/common';
import type { DateWindow, PeriodCalendar } from '../academic-periods.types.js';

/**
 * Checks that the dates are coherent:
 * - fechaInicio < fechaCierre <= fechaFin
 * - every window starts before it ends and fits within the period
 */
export function assertCoherentCalendar(calendar: PeriodCalendar): void {
  const { fechaInicio, fechaFin, fechaCierre } = calendar;

  if (fechaInicio >= fechaFin) {
    throw new BadRequestException('fechaInicio debe ser anterior a fechaFin.');
  }
  if (fechaCierre <= fechaInicio || fechaCierre > fechaFin) {
    throw new BadRequestException(
      'fechaCierre debe ser posterior a fechaInicio y no exceder fechaFin.',
    );
  }
  assertWindowsFit('ventanasCargaCortes', calendar);
  assertWindowsFit('ventanasAutorreportes', calendar);
}

function assertWindowsFit(
  field: 'ventanasCargaCortes' | 'ventanasAutorreportes',
  calendar: PeriodCalendar,
): void {
  calendar[field].forEach((window, index) => {
    if (!isWithinPeriod(window, calendar)) {
      throw new BadRequestException(
        `${field}[${index}] debe empezar antes de terminar y estar dentro del periodo.`,
      );
    }
  });
}

function isWithinPeriod(window: DateWindow, period: PeriodCalendar): boolean {
  return (
    window.fechaInicio < window.fechaFin &&
    window.fechaInicio >= period.fechaInicio &&
    window.fechaFin <= period.fechaFin
  );
}
