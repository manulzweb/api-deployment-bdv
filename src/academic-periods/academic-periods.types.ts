import type { z } from 'zod';
import type { StoredRecord } from '../common/persistence/in-memory-store.js';
import type { periodStatusSchema } from './schemas/period-response.schema.js';

export type PeriodStatus = z.infer<typeof periodStatusSchema>;

export interface DateWindow {
  nombre?: string;
  corteOrden?: number;
  fechaInicio: Date;
  fechaFin: Date;
}

/** Dates that define the calendar of a period. */
export interface PeriodCalendar {
  fechaInicio: Date;
  fechaFin: Date;
  /** Ordinary deadline to submit grades. */
  fechaCierre: Date;
  ventanasCargaCortes: DateWindow[];
  ventanasAutorreportes: DateWindow[];
}

export interface AcademicPeriod extends StoredRecord, PeriodCalendar {
  codigo: string;
  estado: PeriodStatus;
}

/** Exceptions of a period for one IES (`periodos_ies_config`). */
export interface PeriodIesConfig extends StoredRecord {
  periodoId: string;
  iesId: string;
  fechaLimiteExtendida: Date | null;
  motivoAmpliacion: string | null;
  cerrado: boolean;
  fechaCierreIes: Date | null;
  motivoCierre: string | null;
}

export const PERIOD_AUDIT_ENTITY = 'periodos';

export const ACADEMIC_PERIOD_OPENED_EVENT = 'academic-period.opened';

export interface AcademicPeriodOpenedEvent {
  periodoId: string;
  codigo: string;
  usuarioId: string;
  openedAt: Date;
}
