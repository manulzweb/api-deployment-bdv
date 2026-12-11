import { BadRequestException } from '@nestjs/common';
import {
  IES_ESTADOS,
  type IesContactData,
  type IesEstado,
} from './ies.types.js';

const ALLOWED_IES_STATES = new Set<string>(Object.values(IES_ESTADOS));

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

export function normalizeNit(value: unknown): string {
  const trimmed = normalizeRequiredText(value, 'nit');
  return trimmed.replaceAll(/\s+/g, '');
}

export function validateIesEstado(value: unknown): IesEstado {
  if (typeof value !== 'string' || !ALLOWED_IES_STATES.has(value)) {
    throw new BadRequestException(
      `Estado de IES inválido. Valores permitidos: ${Object.values(IES_ESTADOS).join(', ')}.`,
    );
  }
  return value as IesEstado;
}

export function normalizeContactData(
  value: unknown,
): IesContactData | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return null;
  }
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException(
      'El campo "datosContacto" debe ser un objeto o null.',
    );
  }

  const raw = value as Record<string, unknown>;
  const contact: IesContactData = {};
  const allowedKeys: Array<keyof IesContactData> = [
    'nombreContacto',
    'correo',
    'telefono',
    'direccion',
    'sitioWeb',
  ];

  for (const key of allowedKeys) {
    const fieldValue = raw[key];
    if (fieldValue === undefined || fieldValue === null) {
      continue;
    }
    if (typeof fieldValue !== 'string') {
      throw new BadRequestException(
        `El campo "datosContacto.${key}" debe ser una cadena de texto.`,
      );
    }
    const trimmed = fieldValue.trim();
    if (trimmed.length > 0) {
      contact[key] = trimmed;
    }
  }

  return Object.keys(contact).length > 0 ? contact : null;
}
