import { AuditInterceptor } from './audit.interceptor.js';

interface InterceptorConSanitizacion {
  sanitizarDatos: (valor: unknown, profundidad?: number) => unknown;
}

describe('AuditInterceptor.sanitizarDatos', () => {
  const interceptor = new AuditInterceptor(
    {} as never,
    {} as never,
    {} as never,
  );
  const sanitizar = (valor: unknown): unknown =>
    (interceptor as unknown as InterceptorConSanitizacion).sanitizarDatos(
      valor,
    );

  it('redacta credenciales y tokens de forma recursiva', () => {
    const entrada = {
      id: 'usuario-1',
      password: 'secreto',
      perfil: {
        nombre: 'Ana',
        passwordHash: '$2b$12$hash',
        refreshToken: 'refresh',
        token: 'token',
        tokenHash: 'hash',
        secret: 'shh',
      },
      sesiones: [{ accessToken: 'abc' }, { token: 'def' }],
    };

    expect(sanitizar(entrada)).toEqual({
      id: 'usuario-1',
      password: '[REDACTADO]',
      perfil: {
        nombre: 'Ana',
        passwordHash: '[REDACTADO]',
        refreshToken: '[REDACTADO]',
        token: '[REDACTADO]',
        tokenHash: '[REDACTADO]',
        secret: '[REDACTADO]',
      },
      sesiones: [
        { accessToken: '[REDACTADO]' },
        { token: '[REDACTADO]' },
      ],
    });
  });

  it('no muta el objeto original', () => {
    const entrada = { password: 'plano', anidado: { token: 'abc' } };
    sanitizar(entrada);

    expect(entrada.password).toBe('plano');
    expect(entrada.anidado.token).toBe('abc');
  });

  it('convierte Date a ISO y corta referencias circulares', () => {
    const entrada: Record<string, unknown> = {
      fecha: new Date('2026-01-02T03:04:05.000Z'),
    };
    entrada.circular = entrada;

    expect(sanitizar(entrada)).toEqual({
      fecha: '2026-01-02T03:04:05.000Z',
      circular: '[CIRCULAR]',
    });
  });

  it('redacta binarios', () => {
    expect(sanitizar(Buffer.from('contenido'))).toBe('[BINARIO_REDACTADO]');
  });
});
