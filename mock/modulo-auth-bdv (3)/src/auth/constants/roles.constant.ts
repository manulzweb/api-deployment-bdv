/**
 * ROLES Y PERMISOS
 *
 * Fuente: Diseño funcional "Beca de tu Vida", secciones 11 (permisos) y 14.2 (roles del MVP).
 *
 * Este archivo solo dice QUÉ puede hacer cada rol. El rol de cada usuario NUNCA se
 * toma de la petición: se lee de la base de datos (ver services/usuario-autenticado.service.ts).
 */

/** Roles del MVP (sección 14.2: "Roles Admin, Operador, Estudiante"). */
export enum Rol {
  ADMIN = 'ADMIN', // Equipo de la Secretaría
  OPERADOR = 'OPERADOR', // Funcionario de una IES
  ESTUDIANTE = 'ESTUDIANTE', // Becario
}

export enum Permiso {
  IES_CONFIGURAR = 'ies:configurar',
  MODELO_CONFIGURAR = 'modelo:configurar',
  ESTUDIANTES_GESTIONAR = 'estudiantes:gestionar',
  FICHA_REGISTRAR = 'ficha:registrar',
  FICHA_REVISAR = 'ficha:revisar',
  PERIODO_CIERRE_SOLICITAR = 'periodo:cierre:solicitar',
  PERIODO_CIERRE_APROBAR = 'periodo:cierre:aprobar',
  PERIODO_REABRIR = 'periodo:reabrir', // sección 13: solo Admin
  PROMOCION_EJECUTAR = 'promocion:ejecutar',
  PROMOCION_APROBAR_EXCEPCION = 'promocion:aprobar-excepcion',
  AUTORREPORTE_DILIGENCIAR = 'autorreporte:diligenciar',
  PLAN_EDITAR = 'plan:editar',
  PLAN_ACTIVIDADES_REGISTRAR = 'plan:actividades:registrar',
  PLAN_APROBAR = 'plan:aprobar',
  EVIDENCIA_CARGAR = 'evidencia:cargar',
  REPORTES_VER = 'reportes:ver',
  EXPORTAR = 'exportar',
  BITACORA_VER = 'bitacora:ver',
}

/** Matriz de la sección 11: qué permisos tiene cada rol. */
export const PERMISOS_POR_ROL: Record<Rol, Permiso[]> = {
  [Rol.ADMIN]: [
    Permiso.IES_CONFIGURAR,
    Permiso.MODELO_CONFIGURAR,
    Permiso.ESTUDIANTES_GESTIONAR,
    Permiso.FICHA_REVISAR,
    Permiso.PERIODO_CIERRE_APROBAR,
    Permiso.PERIODO_REABRIR,
    Permiso.PROMOCION_EJECUTAR,
    Permiso.PROMOCION_APROBAR_EXCEPCION,
    Permiso.PLAN_APROBAR,
    Permiso.EVIDENCIA_CARGAR,
    Permiso.REPORTES_VER,
    Permiso.EXPORTAR,
    Permiso.BITACORA_VER,
  ],
  [Rol.OPERADOR]: [
    Permiso.MODELO_CONFIGURAR, // solo si su IES se lo delega (ver acceso.policy.ts)
    Permiso.ESTUDIANTES_GESTIONAR,
    Permiso.FICHA_REGISTRAR,
    Permiso.PERIODO_CIERRE_SOLICITAR,
    Permiso.PROMOCION_EJECUTAR,
    Permiso.PLAN_EDITAR,
    Permiso.EVIDENCIA_CARGAR,
    Permiso.REPORTES_VER,
    Permiso.EXPORTAR,
  ],
  [Rol.ESTUDIANTE]: [
    Permiso.AUTORREPORTE_DILIGENCIAR,
    Permiso.PLAN_ACTIVIDADES_REGISTRAR,
    Permiso.EVIDENCIA_CARGAR,
    Permiso.REPORTES_VER,
  ],
};

/** Revisa que un texto leído de la BD sea uno de los roles conocidos. */
export function esRolValido(valor: string): valor is Rol {
  const roles: string[] = Object.values(Rol);
  return roles.includes(valor);
}
