import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Prisma, type Bitacora } from '../../generated/prisma/client.js';
import {
  AccionAuditoria,
  RolUsuario,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { PaginationDto } from './dto/pagination.dto.js';
import type { QueryBitacoraDto } from './dto/query-bitacora.dto.js';
import type { UsuarioAuditoria } from './types/audit.types.js';

export interface RegistrarAuditoriaInput {
  usuarioId: string;
  usuarioRol: string;
  iesId?: string | null;
  accion: AccionAuditoria;
  entidad: string;
  entidadId: string;
  estudianteId?: string | null;
  valorAnterior?: Prisma.InputJsonValue;
  valorNuevo?: Prisma.InputJsonValue;
  motivo?: string | null;
  ipOrigen?: string | null;
}

export interface RegistrarExportacionInput {
  usuarioId: string;
  usuarioRol: string;
  iesId?: string | null;
  entidad?: string;
  entidadId?: string;
  reporteId?: string;
  formato: string;
  filtros?: Prisma.InputJsonValue;
  totalRegistros?: number;
  motivo?: string | null;
  ipOrigen?: string | null;
}

export interface PaginaBitacora {
  data: Bitacora[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

/**
 * Servicio transversal de auditoría.
 *
 * Por diseño NO expone update/delete sobre Bitacora: la bitácora es
 * append-only. Todas las lecturas usan el cliente base de Prisma para poder
 * consultar registros históricos sin el filtro de soft delete.
 */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Único punto de escritura de Bitacora. No valida permisos: debe invocarse
   * desde código de confianza (interceptor, Auth, jobs internos).
   */
  async registrar(input: RegistrarAuditoriaInput): Promise<Bitacora> {
    const data: Prisma.BitacoraCreateInput = {
      usuarioId: input.usuarioId,
      usuarioRol: input.usuarioRol,
      iesId: input.iesId ?? null,
      accion: input.accion,
      entidad: input.entidad,
      entidadId: input.entidadId,
      estudianteId: input.estudianteId ?? null,
      motivo: input.motivo ?? null,
      ipOrigen: input.ipOrigen ?? null,
    };

    if (input.valorAnterior !== undefined) {
      data.valorAnterior = input.valorAnterior;
    }
    if (input.valorNuevo !== undefined) {
      data.valorNuevo = input.valorNuevo;
    }

    return this.prisma.bitacora.create({ data });
  }

  /**
   * Registra una exportación de reporte con su trazabilidad mínima.
   */
  async registrarExportacion(
    input: RegistrarExportacionInput,
  ): Promise<Bitacora> {
    const entidadId =
      input.entidadId ?? input.reporteId ?? `exportacion-${Date.now()}`;

    return this.registrar({
      usuarioId: input.usuarioId,
      usuarioRol: input.usuarioRol,
      iesId: input.iesId,
      accion: AccionAuditoria.EXPORTAR_REPORTE,
      entidad: input.entidad ?? 'Reporte',
      entidadId,
      valorNuevo: {
        formato: input.formato,
        filtros: input.filtros ?? {},
        totalRegistros: input.totalRegistros ?? null,
      },
      motivo: input.motivo,
      ipOrigen: input.ipOrigen,
    });
  }

  /**
   * Reporte general paginado y filtrable.
   *
   * Un OPERADOR_IES sólo puede ver registros de su propia IES; el filtro se
   * impone en el servidor y no puede ampliarse desde query params.
   */
  async buscarBitacoraGeneral(
    query: QueryBitacoraDto,
    usuario: UsuarioAuditoria,
  ): Promise<PaginaBitacora> {
    const where = this.construirWhere(query, usuario);
    return this.paginar(where, query.page, query.limit);
  }

  /**
   * Historial cronológico de un becario.
   *
   * TODO(auth/dominio): el modelo `Estudiante` todavía no existe en
   * prisma/schema.prisma. Cuando el equipo de becas lo agregue, reemplazar la
   * mitigación por la validación de pertenencia real:
   *
   *   const estudiante = await this.prisma.estudiante.findFirst({
   *     where: { id: estudianteId, iesId: usuario.iesId, deletedAt: null },
   *     select: { id: true },
   *   });
   *   if (!estudiante) {
   *     throw new ForbiddenException('El estudiante no pertenece a su IES.');
   *   }
   *
   * Mientras tanto se filtra la bitácora por la IES del operador, de modo que
   * nunca pueda leer registros de otra IES a través de este endpoint.
   */
  async buscarHistorialEstudiante(
    estudianteId: string,
    query: PaginationDto,
    usuario: UsuarioAuditoria,
  ): Promise<PaginaBitacora> {
    if (!estudianteId) {
      throw new BadRequestException('El estudianteId es obligatorio.');
    }

    const where: Prisma.BitacoraWhereInput = { estudianteId };

    if (usuario.rol === RolUsuario.OPERADOR_IES) {
      if (!usuario.iesId) {
        throw new ForbiddenException(
          'El operador no tiene una IES asignada; no puede consultar estudiantes.',
        );
      }
      where.iesId = usuario.iesId;
    }

    return this.paginar(where, query.page, query.limit);
  }

  private construirWhere(
    query: QueryBitacoraDto,
    usuario: UsuarioAuditoria,
  ): Prisma.BitacoraWhereInput {
    const where: Prisma.BitacoraWhereInput = {};

    if (query.usuarioId) where.usuarioId = query.usuarioId;
    if (query.accion) where.accion = query.accion;
    if (query.entidad) where.entidad = query.entidad;
    if (query.entidadId) where.entidadId = query.entidadId;
    if (query.estudianteId) where.estudianteId = query.estudianteId;

    if (query.fechaDesde || query.fechaHasta) {
      const desde = query.fechaDesde ? new Date(query.fechaDesde) : undefined;
      const hasta = query.fechaHasta ? new Date(query.fechaHasta) : undefined;

      if (desde && hasta && desde > hasta) {
        throw new BadRequestException(
          'fechaDesde no puede ser posterior a fechaHasta.',
        );
      }

      where.fecha = {};
      if (desde) where.fecha.gte = desde;
      if (hasta) where.fecha.lte = hasta;
    }

    if (usuario.rol === RolUsuario.OPERADOR_IES) {
      if (!usuario.iesId) {
        throw new ForbiddenException(
          'El operador no tiene una IES asignada; no puede consultar la bitácora.',
        );
      }
      if (query.iesId && query.iesId !== usuario.iesId) {
        throw new ForbiddenException(
          'No está autorizado a consultar la bitácora de otra IES.',
        );
      }
      where.iesId = usuario.iesId;
    } else if (query.iesId) {
      where.iesId = query.iesId;
    }

    return where;
  }

  private async paginar(
    where: Prisma.BitacoraWhereInput,
    page?: number,
    limit?: number,
  ): Promise<PaginaBitacora> {
    const pagina = Math.max(1, page ?? 1);
    const tamano = Math.min(100, Math.max(1, limit ?? 20));
    const skip = (pagina - 1) * tamano;

    const [data, total] = await this.prisma.$transaction([
      this.prisma.bitacora.findMany({
        where,
        orderBy: [{ fecha: 'desc' }, { id: 'desc' }],
        skip,
        take: tamano,
      }),
      this.prisma.bitacora.count({ where }),
    ]);

    return {
      data,
      meta: {
        page: pagina,
        limit: tamano,
        total,
        totalPages: Math.ceil(total / tamano),
        hasNext: skip + data.length < total,
        hasPrev: pagina > 1,
      },
    };
  }
}
