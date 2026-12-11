import { BadRequestException } from '@nestjs/common';
import {
  type DateWindow,
  PERIODO_ESTADOS,
  type PeriodoEstado,
} from './academic-periods.types.js';

const ALLOWED_PERIODO_STATES = new Set<string>(Object.values(PERIODO_ESTADOS));

export function ensureObjectPayload(
  payload: unknown,
  context: string,
): Record<string, unknown> {
  if (
    payload === null ||
    payload === undefined ||
    typeof payload !== 'object' ||
    Array.isArray(payload)
  ) {
    throw new BadRequestException(
      `El cuerpo de la solicitud para ${context} debe ser un objeto JSON válido.`,
    );
  }
  return payload as Record<string, unknown>;
}

export function normalizeRequiredText(
  value: unknown,
  fieldName: string,
): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new BadRequestException(
      `El campo "${fieldName}" es obligatorio y no puede estar vacío.`,
    );
  }
  return value.trim();
}

export function normalizeOptionalText(
  value: unknown,
  fieldName: string,
): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new BadRequestException(
      `El campo "${fieldName}" debe ser una cadena de texto.`,
    );
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function parseRequiredDate(value: unknown, fieldName: string): Date {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new BadRequestException(
        `El campo "${fieldName}" debe ser una fecha válida.`,
      );
    }
    return new Date(value.getTime());
  }

  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }

  throw new BadRequestException(
    `El campo "${fieldName}" es obligatorio y debe tener formato de fecha válido (ISO 8601).`,
  );
}

export function parseDateWindows(
  value: unknown,
  fieldName: string,
): DateWindow[] {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new BadRequestException(
      `El campo "${fieldName}" debe ser un arreglo de ventanas de fechas.`,
    );
  }

  return value.map((item, index) => {
    const raw = ensureObjectPayload(item, `${fieldName}[${index}]`);
    const fechaInicio = parseRequiredDate(
      raw.fechaInicio,
      `${fieldName}[${index}].fechaInicio`,
    );
    const fechaFin = parseRequiredDate(
      raw.fechaFin,
      `${fieldName}[${index}].fechaFin`,
    );

    const nombre =
      raw.nombre !== undefined
        ? normalizeRequiredText(raw.nombre, `${fieldName}[${index}].nombre`)
        : undefined;

    let corteOrden: number | undefined;
    if (raw.corteOrden !== undefined) {
      if (
        typeof raw.corteOrden !== 'number' ||
        !Number.isInteger(raw.corteOrden) ||
        raw.corteOrden < 1
      ) {
        throw new BadRequestException(
          `El campo "${fieldName}[${index}].corteOrden" debe ser un entero positivo.`,
        );
      }
      corteOrden = raw.corteOrden;
    }

    return {
      ...(nombre !== undefined ? { nombre } : {}),
      ...(corteOrden !== undefined ? { corteOrden } : {}),
      fechaInicio,
      fechaFin,
    };
  });
}

export function validatePeriodoEstado(value: unknown): PeriodoEstado {
  if (typeof value !== 'string' || !ALLOWED_PERIODO_STATES.has(value)) {
    throw new BadRequestException(
      `Estado de periodo inválido. Valores permitidos: ${Object.values(PERIODO_ESTADOS).join(', ')}.`,
    );
  }
  return value as PeriodoEstado;
}

/**
 * Verifies chronological consistency for a period:
 * - fechaInicio < fechaFin
 * - fechaInicio < fechaCierre <= fechaFin
 * - every window has inicio < fin and is contained within [fechaInicio, fechaFin]
 */
export function validateChronologicalCoherence(params: {
  fechaInicio: Date;
  fechaFin: Date;
  fechaCierre: Date;
  ventanasCargaCortes: DateWindow[];
  ventanasAutorreportes: DateWindow[];
}): void {
  const {
    fechaInicio,
    fechaFin,
    fechaCierre,
    ventanasCargaCortes,
    ventanasAutorreportes,
  } = params;

  if (fechaInicio.getTime() >= fechaFin.getTime()) {
    throw new BadRequestException(
      'Coherencia cronológica inválida: fechaInicio debe ser estrictamente anterior a fechaFin.',
    );
  }

  if (
    fechaCierre.getTime() <= fechaInicio.getTime() ||
    fechaCierre.getTime() > fechaFin.getTime()
  ) {
    throw new BadRequestException(
      'Coherencia cronológica inválida: fechaCierre debe ser posterior a fechaInicio y no exceder fechaFin.',
    );
  }

  validateWindowList(
    ventanasCargaCortes,
    'ventanasCargaCortes',
    fechaInicio,
    fechaFin,
  );
  validateWindowList(
    ventanasAutorreportes,
    'ventanasAutorreportes',
    fechaInicio,
    fechaFin,
  );
}

function validateWindowList(
  windows: DateWindow[],
  fieldName: string,
  periodStart: Date,
  periodEnd: Date,
): void {
  for (let i = 0; i < windows.length; i += 1) {
    const win = windows[i];
    if (!win) {
      continue;
    }
    if (win.fechaInicio.getTime() >= win.fechaFin.getTime()) {
      throw new BadRequestException(
        `Ventana inválida en ${fieldName}[${i}]: fechaInicio debe ser anterior a fechaFin.`,
      );
    }
    if (
      win.fechaInicio.getTime() < periodStart.getTime() ||
      win.fechaFin.getTime() > periodEnd.getTime()
    ) {
      throw new BadRequestException(
        `Ventana fuera de rango en ${fieldName}[${i}]: debe estar contenida entre fechaInicio y fechaFin del periodo.`,
      );
    }
  }
}
