import { Injectable, NotFoundException } from '@nestjs/common';
import { AuthorizationService } from '@nestjs/authorization';
import type { Usuario } from '../interfaces/usuario.interface.js';
import { AccesoPolicy } from '../policies/acceso.policy.js';

/**
 * CAPA DE SEGURIDAD 6: alcance de los datos (regla 12).
 *
 * @Requiere() dice QUÉ acción puede hacer el usuario.
 * Este servicio dice SOBRE QUÉ registros puede hacerla.
 *
 * Reglas para usarlo bien:
 * - El registro (estudiante, IES…) se lee de la BD, nunca se toma del body.
 * - Fuera del alcance se responde 404 y no 403, para no revelar que el registro existe.
 */
@Injectable()
export class AlcanceService {
  constructor(private readonly authorization: AuthorizationService) {}

  /**
   * Filtro para listados. Agrégalo al WHERE de la consulta:
   *   repo.listar({ ...alcance.filtro(usuario) })
   */
  filtro(usuario: Usuario): { iesId?: string; estudianteId?: string } {
    if (usuario.alcance.tipo === 'IES') {
      return { iesId: usuario.alcance.iesId };
    }
    if (usuario.alcance.tipo === 'ESTUDIANTE') {
      return { estudianteId: usuario.alcance.estudianteId };
    }
    return {}; // GLOBAL: sin filtro
  }

  /** Lanza 404 si la IES no está en el alcance del usuario. */
  async asegurarIes(usuario: Usuario, iesId: string): Promise<void> {
    const permitido = await this.authorization.can(
      AccesoPolicy,
      'accederIes',
      usuario,
      iesId,
    );
    if (!permitido) {
      throw new NotFoundException();
    }
  }

  /** Lanza 404 si el estudiante no está en el alcance del usuario. */
  async asegurarEstudiante(
    usuario: Usuario,
    estudiante: { id: string; iesId: string },
  ): Promise<void> {
    const permitido = await this.authorization.can(
      AccesoPolicy,
      'accederEstudiante',
      usuario,
      estudiante,
    );
    if (!permitido) {
      throw new NotFoundException();
    }
  }

  /** Lanza 403 si el usuario no puede configurar el modelo de esa IES. */
  async asegurarConfigurarModelo(
    usuario: Usuario,
    ies: { id: string; delegaModelo: boolean },
  ): Promise<void> {
    await this.authorization.authorize(
      AccesoPolicy,
      'configurarModelo',
      usuario,
      ies,
    );
  }
}
