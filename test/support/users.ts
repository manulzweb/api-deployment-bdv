import {
  PERMISOS_POR_ROL,
  Rol,
} from '../../src/auth/constants/roles.constant.js';
import type { Alcance, Usuario } from '../../src/auth/index.js';

function buildUser(rol: Rol, alcance: Alcance): Usuario {
  return {
    id: `user-${rol.toLowerCase()}`,
    sesionId: 'session-1',
    email: `${rol.toLowerCase()}@example.com`,
    nombre: rol,
    rol,
    alcance,
    permisos: PERMISOS_POR_ROL[rol],
  };
}

export const adminUser = buildUser(Rol.ADMIN, { tipo: 'GLOBAL' });

export const operatorOf = (iesId: string): Usuario =>
  buildUser(Rol.OPERADOR, { tipo: 'IES', iesId });
