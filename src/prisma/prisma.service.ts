import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../generated/prisma/client.js';

/**
 * Modelos de negocio que deben usar borrado lógico.
 *
 * Se comparan contra el nombre del modelo en `schema.prisma`. Si un modelo aún
 * no existe, la extensión simplemente no lo intercepta; cuando el equipo lo
 * agregue con `deletedAt DateTime?`, empezará a funcionar automáticamente.
 */
const MODELOS_SOFT_DELETE = new Set<string>([
  'Estudiante',
  'FichaSeguimiento',
  'PlanCondonacion',
  'Evidencia',
  'ModeloCalificacion',
  'IES',
  'Programa',
]);

const OPERACIONES_LECTURA = new Set<string>(['findMany', 'findFirst', 'count']);

interface ArgsConsulta {
  where?: Record<string, unknown>;
  [clave: string]: unknown;
}

interface DelegadoSoftDelete {
  update(args: {
    where: unknown;
    data: { deletedAt: Date };
  }): Promise<unknown>;
  updateMany(args: {
    where: unknown;
    data: { deletedAt: Date };
  }): Promise<{ count: number }>;
}

/**
 * Convierte `Estudiante` -> `estudiante`, `IES` -> `iES`, etc. Prisma expone
 * los delegados en camelCase (solo cambia la primera letra del modelo).
 */
function nombreDelegado(modelo: string): string {
  return modelo.length > 0
    ? `${modelo.charAt(0).toLowerCase()}${modelo.slice(1)}`
    : modelo;
}

function agregarFiltroSoftDelete(args: ArgsConsulta | undefined): ArgsConsulta {
  const where = args?.where ?? {};
  return {
    ...(args ?? {}),
    // AND conserva cualquier filtro previo del llamador y agrega deletedAt: null.
    where: { AND: [where, { deletedAt: null }] },
  };
}

/**
 * Extensión de Prisma que transforma borrados físicos en borrados lógicos y
 * oculta registros eliminados en las lecturas normales.
 *
 * Importante: se aplica al cliente `this.db` de PrismaService. El cliente base
 * (`this.prisma` en los consumidores) queda sin extensión para consultas
 * históricas de auditoría.
 */
export const extensionSoftDelete = Prisma.defineExtension((client) =>
  client.$extends({
    name: 'softDelete',
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!MODELOS_SOFT_DELETE.has(model)) {
            return query(args);
          }

          // El callback de una query extension no recibe el delegado del modelo
          // (`this` no es el delegado), por eso tomamos el cliente capturado en
          // la factory de defineExtension. Se usa para convertir delete ->
          // update; las lecturas siguen ejecutándose con `query(args)` para
          // conservar el contexto (transacciones, otras extensiones).
          const delegado = (
            client as unknown as Record<
              string,
              DelegadoSoftDelete | undefined
            >
          )[nombreDelegado(model)];

          if (!delegado) {
            return query(args);
          }

          switch (operation) {
            case 'delete': {
              const { where } = (args ?? {}) as ArgsConsulta;
              return delegado.update({
                where,
                data: { deletedAt: new Date() },
              });
            }

            case 'deleteMany': {
              const { where } = (args ?? {}) as ArgsConsulta;
              return delegado.updateMany({
                where: { AND: [where ?? {}, { deletedAt: null }] },
                data: { deletedAt: new Date() },
              });
            }

            default: {
              if (OPERACIONES_LECTURA.has(operation)) {
                return query(agregarFiltroSoftDelete(args as ArgsConsulta));
              }
              return query(args);
            }
          }
        },
      },
    },
  }),
);

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  /**
   * Cliente con la extensión de soft delete.
   *
   * Uso en otros servicios:
   *   constructor(private readonly prisma: PrismaService) {}
   *   this.prisma.db.estudiante.findMany()   // excluye deletedAt != null
   *   this.prisma.estudiante.findMany()      // cliente base, sin filtro
   */
  public readonly db: PrismaClient;

  constructor(private readonly configService: ConfigService) {
    const connectionString =
      configService.get<string>('DATABASE_URL') ?? process.env.DATABASE_URL;

    if (!connectionString) {
      throw new Error(
        'DATABASE_URL no está definida. Revise el archivo .env (ver .env.example).',
      );
    }

    // Prisma ORM 7 exige un driver adapter para SQL en runtime.
    const adapter = new PrismaPg({ connectionString });
    super({ adapter });

    this.db = this.$extends(extensionSoftDelete) as PrismaClient;
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    this.logger.log('Conexión Prisma cerrada correctamente');
  }
}
