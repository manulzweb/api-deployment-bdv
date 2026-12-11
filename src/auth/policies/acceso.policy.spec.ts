import { AccesoPolicy } from './acceso.policy.js';
import { Permiso, PERMISOS_POR_ROL, Rol } from '../constants/roles.constant.js';
import type { Alcance, Usuario } from '../interfaces/usuario.interface.js';

const usuario = (rol: Rol, alcance: Alcance): Usuario => ({
  id: 'u',
  sesionId: 's',
  email: 'u@x.co',
  nombre: 'U',
  rol,
  alcance,
  permisos: PERMISOS_POR_ROL[rol],
});

describe('AccesoPolicy', () => {
  const policy = new AccesoPolicy();
  const admin = usuario(Rol.ADMIN, { tipo: 'GLOBAL' });
  const operador = usuario(Rol.OPERADOR, { tipo: 'IES', iesId: 'ies-a' });
  const estudiante = usuario(Rol.ESTUDIANTE, {
    tipo: 'ESTUDIANTE',
    estudianteId: 'e1',
    iesId: 'ies-a',
  });

  it('tiene(): según la matriz de la sección 11', () => {
    expect(policy.tiene(admin, Permiso.BITACORA_VER)).toBe(true);
    expect(policy.tiene(operador, Permiso.BITACORA_VER)).toBe(false);
    expect(policy.tiene(operador, Permiso.FICHA_REGISTRAR)).toBe(true);
    expect(policy.tiene(estudiante, Permiso.AUTORREPORTE_DILIGENCIAR)).toBe(
      true,
    );
    expect(policy.tiene(null, Permiso.REPORTES_VER)).toBe(false);
  });

  it('accederEstudiante(): operador solo su IES, estudiante solo sí mismo', () => {
    expect(
      policy.accederEstudiante(operador, { id: 'e1', iesId: 'ies-a' }),
    ).toBe(true);
    expect(
      policy.accederEstudiante(operador, { id: 'e2', iesId: 'ies-b' }),
    ).toBe(false);
    expect(
      policy.accederEstudiante(estudiante, { id: 'e1', iesId: 'ies-a' }),
    ).toBe(true);
    expect(
      policy.accederEstudiante(estudiante, { id: 'e3', iesId: 'ies-a' }),
    ).toBe(false);
    expect(policy.accederEstudiante(admin, { id: 'e9', iesId: 'ies-z' })).toBe(
      true,
    );
  });

  it('configurarModelo(): operador solo con delegación y en su IES', () => {
    expect(
      policy.configurarModelo(operador, { id: 'ies-a', delegaModelo: false }),
    ).toBe(false);
    expect(
      policy.configurarModelo(operador, { id: 'ies-a', delegaModelo: true }),
    ).toBe(true);
    expect(
      policy.configurarModelo(operador, { id: 'ies-b', delegaModelo: true }),
    ).toBe(false);
    expect(
      policy.configurarModelo(admin, { id: 'ies-b', delegaModelo: false }),
    ).toBe(true);
    expect(
      policy.configurarModelo(estudiante, { id: 'ies-a', delegaModelo: true }),
    ).toBe(false);
  });

  describe('Supervisor (sección 3.1)', () => {
    const supervisor = usuario(Rol.SUPERVISOR, { tipo: 'GLOBAL' });

    it('aprueba planes, ve reportes y exporta', () => {
      expect(policy.tiene(supervisor, Permiso.PLAN_APROBAR)).toBe(true);
      expect(policy.tiene(supervisor, Permiso.REPORTES_VER)).toBe(true);
      expect(policy.tiene(supervisor, Permiso.EXPORTAR)).toBe(true);
    });

    it('no configura, no gestiona estudiantes ni ve la bitácora', () => {
      expect(policy.tiene(supervisor, Permiso.IES_CONFIGURAR)).toBe(false);
      expect(policy.tiene(supervisor, Permiso.MODELO_CONFIGURAR)).toBe(false);
      expect(policy.tiene(supervisor, Permiso.ESTUDIANTES_GESTIONAR)).toBe(
        false,
      );
      expect(policy.tiene(supervisor, Permiso.FICHA_REVISAR)).toBe(false);
      expect(policy.tiene(supervisor, Permiso.BITACORA_VER)).toBe(false);
    });

    it('alcance global: accede a estudiantes de cualquier IES', () => {
      expect(
        policy.accederEstudiante(supervisor, { id: 'e9', iesId: 'ies-z' }),
      ).toBe(true);
      expect(policy.accederIes(supervisor, 'ies-z')).toBe(true);
    });

    it('no puede configurar el modelo de calificación', () => {
      expect(
        policy.configurarModelo(supervisor, {
          id: 'ies-a',
          delegaModelo: true,
        }),
      ).toBe(false);
    });
  });
});
