import { Policy } from '@nestjs/authorization';
import { Permiso, Rol } from '../constants/roles.constant.js';
import type { Usuario } from '../interfaces/usuario.interface.js';

/**
 * CAPAS DE SEGURIDAD 5 y 6: reglas de acceso.
 *
 * Cada método responde true (permitido) o false (denegado).
 * El usuario que reciben ya pasó las capas 1 a 4: su rol viene de la BD.
 *
 *   Capa 5, permiso:  tiene()             → se usa en rutas con @Requiere()
 *   Capa 6, alcance:  accederIes(),
 *                     accederEstudiante(),
 *                     configurarModelo()   → se usan en servicios con AlcanceService
 */
@Policy()
export class AccesoPolicy {
  /**
   * Capa 5: ¿el rol del usuario incluye alguno de estos permisos?
   * El parámetro admite null porque el guard también lo evalúa sin usuario.
   */
  tiene(usuario: Usuario | null, ...permisos: Permiso[]): boolean {
    if (!usuario) {
      return false;
    }
    return permisos.some((permiso) => usuario.permisos.includes(permiso));
  }

  /** Capa 6: el operador solo puede operar sobre su propia IES. */
  accederIes(usuario: Usuario, iesId: string): boolean {
    if (usuario.alcance.tipo === 'GLOBAL') {
      return true;
    }
    if (usuario.alcance.tipo === 'IES') {
      return usuario.alcance.iesId === iesId;
    }
    return false;
  }

  /** Capa 6: operador → estudiantes de su IES. Estudiante → solo él mismo. */
  accederEstudiante(
    usuario: Usuario,
    estudiante: { id: string; iesId: string },
  ): boolean {
    if (usuario.alcance.tipo === 'GLOBAL') {
      return true;
    }
    if (usuario.alcance.tipo === 'IES') {
      return usuario.alcance.iesId === estudiante.iesId;
    }
    return usuario.alcance.estudianteId === estudiante.id;
  }

  /** Sección 11: el operador configura el modelo solo si su IES se lo delega. */
  configurarModelo(
    usuario: Usuario,
    ies: { id: string; delegaModelo: boolean },
  ): boolean {
    if (usuario.rol === Rol.ADMIN) {
      return true;
    }
    if (usuario.rol !== Rol.OPERADOR) {
      return false;
    }
    return ies.delegaModelo && this.accederIes(usuario, ies.id);
  }
}
