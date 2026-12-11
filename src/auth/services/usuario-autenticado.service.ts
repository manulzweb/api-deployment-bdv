import { Injectable } from '@nestjs/common';
import { AuthenticationError } from '@nestjs/authentication';
import { PERMISOS_POR_ROL, Rol } from '../constants/roles.constant.js';
import type { Alcance, Usuario } from '../interfaces/usuario.interface.js';
import { SesionRepository } from '../repositories/sesion.repository.js';
import { UsuarioRepository } from '../repositories/usuario.repository.js';
import {
  usuarioRegistroSchema,
  type UsuarioRegistroValido,
} from '../schemas/usuario-registro.schema.js';

/**
 * CAPAS DE SEGURIDAD 3 y 4
 *
 * Este servicio se llama DESPUÉS de verificar la firma (capas 1 y 2, en /providers).
 * Recibe el id de usuario y de sesión, que vienen firmados, y revisa en la BD:
 *
 *   Capa 3: la sesión existe, no venció y es de ese usuario.
 *           (Si el usuario hizo logout, la sesión ya no existe.)
 *   Capa 4: el usuario existe y tiene un rol válido.
 *
 * Si todo está bien, arma el `Usuario` con el rol y los permisos LEÍDOS DE LA BD.
 * Devuelve null cuando algo falla, y el guard responde 401.
 */
@Injectable()
export class UsuarioAutenticadoService {
  constructor(
    private readonly sesiones: SesionRepository,
    private readonly usuarios: UsuarioRepository,
  ) {}

  async obtener(userId: string, sesionId: string): Promise<Usuario | null> {
    // ---- Capa 3: sesión ----
    const sesion = await this.sesiones.buscarPorId(sesionId);
    if (!sesion) {
      return null; // cerrada o revocada
    }
    if (sesion.userId !== userId) {
      return null; // la sesión es de otra persona
    }
    if (sesion.expiresAt.getTime() <= Date.now()) {
      return null; // vencida
    }

    // ---- Capa 4: usuario ----
    const registro = await this.usuarios.buscarPorId(userId);
    if (!registro) {
      return null;
    }
    // El rol se valida con Zod (schemas/usuario-registro.schema.ts).
    const validado = usuarioRegistroSchema.safeParse(registro);
    if (!validado.success) {
      throw cuentaMalConfigurada('El usuario tiene un rol desconocido');
    }
    const usuario = validado.data;

    return {
      id: usuario.id,
      sesionId: sesion.id,
      email: usuario.email,
      nombre: usuario.nombre,
      rol: usuario.rol,
      alcance: calcularAlcance(usuario.rol, usuario),
      permisos: PERMISOS_POR_ROL[usuario.rol],
    };
  }
}

/**
 * Qué datos puede ver cada rol (regla 12).
 *
 * Cada rol tiene su caso explícito: un rol nuevo sin alcance asignado no compila
 * (en vez de recibir acceso GLOBAL por defecto).
 */
function calcularAlcance(rol: Rol, registro: UsuarioRegistroValido): Alcance {
  switch (rol) {
    case Rol.ADMIN:
    case Rol.SUPERVISOR: // Secretaría: ve todas las IES
      return { tipo: 'GLOBAL' };

    case Rol.OPERADOR:
      if (!registro.iesId) {
        throw cuentaMalConfigurada('El operador no tiene IES asignada');
      }
      return { tipo: 'IES', iesId: registro.iesId };

    case Rol.ESTUDIANTE:
      if (!registro.estudianteId) {
        throw cuentaMalConfigurada('El estudiante no tiene ficha asociada');
      }
      return {
        tipo: 'ESTUDIANTE',
        estudianteId: registro.estudianteId,
        iesId: registro.iesId,
      };

    default: {
      const sinAlcance: never = rol;
      throw cuentaMalConfigurada(
        `El rol ${String(sinAlcance)} no tiene alcance`,
      );
    }
  }
}

/** 401 con un código claro, para saber que hay que corregir la cuenta en la BD. */
function cuentaMalConfigurada(mensaje: string): AuthenticationError {
  return new AuthenticationError(mensaje, { code: 'cuenta_mal_configurada' });
}
