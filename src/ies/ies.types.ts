export const IES_ESTADOS = {
  BORRADOR: 'BORRADOR',
  ACTIVA: 'ACTIVA',
  INACTIVA: 'INACTIVA',
} as const;

export type IesEstado = (typeof IES_ESTADOS)[keyof typeof IES_ESTADOS];

export const IES_ROLES = {
  ADMIN: 'ADMIN',
  SUPERVISOR: 'SUPERVISOR',
  OPERADOR_IES: 'OPERADOR_IES',
  ESTUDIANTE: 'ESTUDIANTE',
  CONSULTA: 'CONSULTA',
} as const;

export type IesActorRole = (typeof IES_ROLES)[keyof typeof IES_ROLES];

export interface RequestActor {
  id?: string | null;
  role?: IesActorRole | null;
  iesId?: string | null;
}

export interface IesContactData {
  nombreContacto?: string;
  correo?: string;
  telefono?: string;
  direccion?: string;
  sitioWeb?: string;
}

export interface IesEntity {
  id: string;
  nombre: string;
  nit: string;
  datosContacto: IesContactData | null;
  estado: IesEstado;
  createdAt: Date;
  updatedAt: Date;
}

export interface ListIesFilter {
  estado?: IesEstado;
  search?: string;
}

export const GRADING_MODEL_PUBLISHED_EVENT = 'grading-model.published';

export interface GradingModelPublishedEvent {
  iesId: string;
  modeloId: string;
  version: number;
  usuarioId?: string | null;
}
