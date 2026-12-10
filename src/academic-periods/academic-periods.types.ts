export const PERIODO_ESTADOS = {
  PROGRAMADO: 'PROGRAMADO',
  ABIERTO: 'ABIERTO',
  CERRADO: 'CERRADO',
} as const;

export type PeriodoEstado =
  (typeof PERIODO_ESTADOS)[keyof typeof PERIODO_ESTADOS];

export const PERIOD_ROLES = {
  ADMIN: 'ADMIN',
  SUPERVISOR: 'SUPERVISOR',
  OPERADOR_IES: 'OPERADOR_IES',
  ESTUDIANTE: 'ESTUDIANTE',
  CONSULTA: 'CONSULTA',
} as const;

export type PeriodActorRole = (typeof PERIOD_ROLES)[keyof typeof PERIOD_ROLES];

export interface PeriodRequestActor {
  id?: string | null;
  role?: PeriodActorRole | null;
  iesId?: string | null;
}

export interface DateWindow {
  nombre?: string;
  corteOrden?: number;
  fechaInicio: Date;
  fechaFin: Date;
}

export interface PeriodoEntity {
  id: string;
  codigo: string;
  fechaInicio: Date;
  fechaFin: Date;
  ventanasCargaCortes: DateWindow[];
  ventanasAutorreportes: DateWindow[];
  fechaCierre: Date;
  estado: PeriodoEstado;
  createdAt: Date;
  updatedAt: Date;
}

export interface PeriodoIesConfigEntity {
  id: string;
  periodoId: string;
  iesId: string;
  fechaLimiteExtendida: Date | null;
  motivoAmpliacion: string | null;
  cerrado: boolean;
  fechaCierreIes: Date | null;
  motivoCierre: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ListPeriodosFilter {
  estado?: PeriodoEstado;
  search?: string;
}

export const ACADEMIC_PERIOD_OPENED_EVENT = 'academic-period.opened';

export interface AcademicPeriodOpenedEvent {
  periodoId: string;
  codigo: string;
  usuarioId?: string | null;
  openedAt: Date;
}
