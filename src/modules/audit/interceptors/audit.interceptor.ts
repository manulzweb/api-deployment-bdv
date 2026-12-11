import {
  BadRequestException,
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { mergeMap, type Observable } from 'rxjs';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { AuditService } from '../audit.service.js';
import {
  AUDITABLE_KEY,
  type AuditableOptions,
} from '../decorators/auditable.decorator.js';
import {
  resolverUsuario,
  type RequestConUsuario,
  type UsuarioAuditoria,
} from '../types/audit.types.js';

// Se compara por subcadena sobre la clave normalizada (sin separadores y en
// minúsculas). `token` cubre refreshToken, accessToken, tokenHash, etc.
const CLAVES_SENSIBLES = [
  'password',
  'secret',
  'token',
  'authorization',
  'apikey',
  'cookie',
];

const LONGITUD_MAXIMA_MOTIVO = 500;
const PROFUNDIDAD_MAXIMA_SANITIZACION = 8;
const LONGITUD_MAXIMA_STRING = 10_000;

interface DelegadoLectura {
  findUnique?: (args: { where: { id: string } }) => Promise<unknown>;
}

/**
 * Interceptor global de auditoría. Sólo actúa en handlers decorados con
 * `@Auditable(...)`; para el resto de rutas es transparente.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    const opciones = this.reflector.getAllAndOverride<AuditableOptions>(
      AUDITABLE_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!opciones) {
      return next.handle();
    }

    const http = context.switchToHttp();
    const request = http.getRequest<RequestConUsuario>();
    const usuario = resolverUsuario(request.user);

    // Fail-closed: ninguna acción auditable puede ejecutarse sin identidad.
    if (!usuario) {
      throw new UnauthorizedException(
        'Se requiere un usuario autenticado para ejecutar esta acción auditada.',
      );
    }

    const motivo = this.extraerMotivo(request.body, opciones.requiereMotivo);
    const entidadId = this.extraerEntidadId(request);
    const valorAnterior = await this.leerValorAnterior(opciones, entidadId);
    const ipOrigen = this.extraerIp(request);

    return next.handle().pipe(
      mergeMap(async (resultado: unknown) => {
        await this.registrarSeguro({
          opciones,
          usuario,
          request,
          entidadId: this.resolverEntidadIdFinal(entidadId, resultado),
          valorAnterior,
          valorNuevo: this.construirValorNuevo(request.body, resultado),
          motivo,
          ipOrigen,
        });

        return resultado;
      }),
    );
  }

  private extraerMotivo(
    body: Record<string, unknown> | undefined,
    requiereMotivo?: boolean,
  ): string | null {
    const crudo = body?.['motivo'];

    if (crudo === undefined || crudo === null || crudo === '') {
      if (requiereMotivo) {
        throw new BadRequestException(
          'El motivo es obligatorio para esta acción y debe tener al menos 5 caracteres.',
        );
      }
      return null;
    }

    if (typeof crudo !== 'string') {
      throw new BadRequestException('El motivo debe ser texto.');
    }

    const motivo = crudo.trim();
    if (requiereMotivo && motivo.length < 5) {
      throw new BadRequestException(
        'El motivo debe tener al menos 5 caracteres.',
      );
    }
    if (motivo.length > LONGITUD_MAXIMA_MOTIVO) {
      throw new BadRequestException(
        `El motivo no puede superar ${LONGITUD_MAXIMA_MOTIVO} caracteres.`,
      );
    }

    return motivo.length > 0 ? motivo : null;
  }

  private extraerEntidadId(request: RequestConUsuario): string | null {
    const desdeParams = request.params?.['id'];
    if (typeof desdeParams === 'string' && desdeParams.length > 0) {
      return desdeParams;
    }

    const body = request.body;
    const desdeBody = body?.['id'] ?? body?.['entidadId'];
    return typeof desdeBody === 'string' && desdeBody.length > 0
      ? desdeBody
      : null;
  }

  private resolverEntidadIdFinal(
    idDesdeRequest: string | null,
    resultado: unknown,
  ): string | null {
    if (idDesdeRequest) return idDesdeRequest;
    if (!resultado || typeof resultado !== 'object') return null;

    const registro = resultado as Record<string, unknown>;
    const id = registro['id'];
    return typeof id === 'string' && id.length > 0 ? id : null;
  }

  private construirValorNuevo(
    body: Record<string, unknown> | undefined,
    resultado: unknown,
  ): Prisma.InputJsonValue | undefined {
    const payload: Record<string, unknown> = {};

    if (body && Object.keys(body).length > 0) {
      payload['body'] = this.sanitizar(body);
    }

    const resumen = this.resumirResultado(resultado);
    if (resumen !== undefined) {
      payload['resultado'] = resumen;
    }

    if (Object.keys(payload).length === 0) {
      return undefined;
    }

    return this.sanitizar(payload) as Prisma.InputJsonValue;
  }

  private resumirResultado(resultado: unknown): unknown {
    if (!resultado || typeof resultado !== 'object') return undefined;
    if (Array.isArray(resultado)) {
      return { tipo: 'lista', total: resultado.length };
    }

    const registro = resultado as Record<string, unknown>;
    const resumen: Record<string, unknown> = {};

    for (const clave of [
      'id',
      'estado',
      'activo',
      'rol',
      'iesId',
      'estudianteId',
      'email',
      'nombre',
      'updatedAt',
      'deletedAt',
    ]) {
      if (clave in registro) {
        resumen[clave] = registro[clave];
      }
    }

    return Object.keys(resumen).length > 0
      ? this.sanitizar(resumen)
      : undefined;
  }

  private async leerValorAnterior(
    opciones: AuditableOptions,
    entidadId: string | null,
  ): Promise<Prisma.InputJsonValue | undefined> {
    if (!entidadId) return undefined;

    const delegado = this.obtenerDelegado(opciones.modeloPrisma);
    if (!delegado?.findUnique) return undefined;

    try {
      const valor = await delegado.findUnique({ where: { id: entidadId } });
      if (!valor || typeof valor !== 'object') return undefined;
      return this.sanitizar(valor) as Prisma.InputJsonValue;
    } catch (error) {
      this.logger.warn(
        `No se pudo leer el valor anterior de ${opciones.modeloPrisma}#${entidadId}: ${this.mensajeError(error)}`,
      );
      return undefined;
    }
  }

  private obtenerDelegado(modeloPrisma: string): DelegadoLectura | null {
    const clave = modeloPrisma.charAt(0).toLowerCase() + modeloPrisma.slice(1);
    const cliente = this.prisma as unknown as Record<string, unknown>;
    const delegado = cliente[clave];

    if (!delegado || typeof delegado !== 'object') {
      return null;
    }

    return delegado as DelegadoLectura;
  }

  private sanitizar(valor: unknown): unknown {
    return this.sanitizarDatos(valor);
  }

  /**
   * Sanitiza recursivamente sin mutar el original:
   * - redacta credenciales/tokens
   * - convierte Date/BigInt a representaciones JSON seguras
   * - corta referencias circulares y binarios
   * - limita profundidad y tamaño de strings
   */
  private sanitizarDatos(
    valor: unknown,
    profundidad = 0,
    vistos = new WeakSet<object>(),
  ): unknown {
    if (profundidad > PROFUNDIDAD_MAXIMA_SANITIZACION) {
      return '[TRUNCADO]';
    }
    if (valor === null || valor === undefined) return valor;
    if (valor instanceof Date) return valor.toISOString();
    if (typeof valor === 'bigint') return valor.toString();
    if (typeof valor === 'string') {
      return valor.length > LONGITUD_MAXIMA_STRING
        ? `${valor.slice(0, LONGITUD_MAXIMA_STRING)}...[TRUNCADO]`
        : valor;
    }
    if (typeof valor !== 'object') {
      return valor;
    }
    if (Buffer.isBuffer(valor) || valor instanceof Uint8Array) {
      return '[BINARIO_REDACTADO]';
    }
    if (vistos.has(valor)) {
      return '[CIRCULAR]';
    }
    vistos.add(valor);

    if (Array.isArray(valor)) {
      return valor.map((item) =>
        item === undefined
          ? null
          : this.sanitizarDatos(item, profundidad + 1, vistos),
      );
    }

    const salida: Record<string, unknown> = {};
    for (const [clave, contenido] of Object.entries(
      valor as Record<string, unknown>,
    )) {
      if (contenido === undefined) continue;
      salida[clave] = this.esClaveSensible(clave)
        ? '[REDACTADO]'
        : this.sanitizarDatos(contenido, profundidad + 1, vistos);
    }
    return salida;
  }

  private esClaveSensible(clave: string): boolean {
    const normalizada = clave.toLowerCase().replace(/[^a-z0-9]/g, '');
    return CLAVES_SENSIBLES.some((sensible) => normalizada.includes(sensible));
  }

  private extraerIp(request: RequestConUsuario): string | null {
    const forwarded = request.headers?.['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
      return forwarded.split(',')[0]?.trim() ?? null;
    }
    if (Array.isArray(forwarded) && forwarded[0]) {
      return forwarded[0].split(',')[0]?.trim() ?? null;
    }

    const realIp = request.headers?.['x-real-ip'];
    if (typeof realIp === 'string' && realIp.trim().length > 0) {
      return realIp.trim();
    }

    return request.ip ?? request.socket?.remoteAddress ?? null;
  }

  private async registrarSeguro(contexto: {
    opciones: AuditableOptions;
    usuario: UsuarioAuditoria;
    request: RequestConUsuario;
    entidadId: string | null;
    valorAnterior?: Prisma.InputJsonValue;
    valorNuevo?: Prisma.InputJsonValue;
    motivo: string | null;
    ipOrigen: string | null;
  }): Promise<void> {
    const entidadId = contexto.entidadId;
    if (!entidadId) {
      this.logger.warn(
        `No se registró auditoría para ${contexto.opciones.entidad}/${contexto.opciones.accion}: no se pudo resolver entidadId.`,
      );
      return;
    }

    try {
      await this.auditService.registrar({
        usuarioId: contexto.usuario.id,
        usuarioRol: String(contexto.usuario.rol),
        iesId: contexto.usuario.iesId,
        accion: contexto.opciones.accion,
        entidad: contexto.opciones.entidad,
        entidadId,
        estudianteId: this.extraerEstudianteId(
          contexto.request,
          contexto.valorNuevo,
        ),
        valorAnterior: contexto.valorAnterior,
        valorNuevo: contexto.valorNuevo,
        motivo: contexto.motivo,
        ipOrigen: contexto.ipOrigen,
      });
    } catch (error) {
      // La auditoría no debe romper la respuesta de negocio ya ejecutada, pero
      // sí debe quedar rastro operativo del fallo.
      this.logger.error(
        `Fallo registrando auditoría ${contexto.opciones.entidad}#${entidadId} (${contexto.opciones.accion}): ${this.mensajeError(error)}`,
      );
    }
  }

  private extraerEstudianteId(
    request: RequestConUsuario,
    valorNuevo?: Prisma.InputJsonValue,
  ): string | null {
    const body = request.body;
    const candidatos = [
      body?.['estudianteId'],
      request.params?.['estudianteId'],
      this.leerCampoDeJson(valorNuevo, 'estudianteId'),
    ];

    for (const candidato of candidatos) {
      if (typeof candidato === 'string' && candidato.length > 0) {
        return candidato;
      }
    }

    return null;
  }

  private leerCampoDeJson(
    valor: Prisma.InputJsonValue | undefined,
    campo: string,
  ): unknown {
    if (!valor || typeof valor !== 'object' || Array.isArray(valor)) {
      return undefined;
    }

    const registro = valor as Record<string, unknown>;
    if (campo in registro) return registro[campo];

    const body = registro['body'];
    if (body && typeof body === 'object' && !Array.isArray(body)) {
      return (body as Record<string, unknown>)[campo];
    }

    const resultado = registro['resultado'];
    if (
      resultado &&
      typeof resultado === 'object' &&
      !Array.isArray(resultado)
    ) {
      return (resultado as Record<string, unknown>)[campo];
    }

    return undefined;
  }

  private mensajeError(error: unknown): string {
    if (error instanceof Error) return error.message;
    return String(error);
  }
}
