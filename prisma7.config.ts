// Configuración de Prisma CLI (Prisma ORM 7).
// La URL de conexión NO vive en prisma/schema.prisma; el runtime la recibe
// a través de @prisma/adapter-pg en PrismaService.
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: process.env['DATABASE_URL'],
  },
});
