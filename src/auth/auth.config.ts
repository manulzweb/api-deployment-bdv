import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { prismaAdapter } from '@better-auth/prisma-adapter';
import { betterAuth } from 'better-auth';
import { openAPI } from 'better-auth/plugins';
import nodemailer from 'nodemailer';
import { PrismaClient } from '../generated/prisma/client.js';

/**
 * Cliente Prisma 7 dedicado a Better Auth (mismo patrón que PrismaService:
 * `@prisma/adapter-pg`, sin URL embebida en el schema).
 */
const connectionString =
  process.env.DATABASE_URL ??
  'postgresql://nodejs:123456@localhost:5435/postgres?schema=public';

export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

/**
 * Callbacks que NestJS inyecta al arrancar (ver AuthBridgeService):
 * el correo real lo envía `MailerService` y el registro de auditoría lo
 * hace `AuditService`. Better Auth se instancia al importar el módulo
 * (antes de que exista el contenedor DI), por eso los callbacks se
 * resuelven de forma diferida a través de estos handlers mutables.
 * Los valores por defecto permiten usar la instancia fuera de NestJS
 * (p. ej. `@better-auth/cli generate`).
 */
type SendResetPasswordHandler = (params: {
  user: { email: string; name: string };
  url: string;
}) => Promise<void>;

type OnPasswordResetHandler = (params: {
  user: { id: string; email: string };
}) => Promise<void>;

let sendResetPasswordHandler: SendResetPasswordHandler = async ({ user, url }) => {
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: false,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await transporter.sendMail({
    from: `"Soporte Beca de tu Vida" <${process.env.SMTP_FROM}>`,
    to: user.email,
    subject: 'Recuperación de contraseña - Beca de tu Vida',
    text: `Hola, ${user.name}.\n\nRecibimos una solicitud para restablecer tu contraseña en la plataforma institucional Beca de tu Vida.\nPara crear una nueva contraseña, abre el siguiente enlace (expira en 15 minutos y solo puede usarse una vez):\n${url}\n\nSi no solicitaste este cambio, puedes ignorar este mensaje.`,
  });
};

let onPasswordResetHandler: OnPasswordResetHandler = async ({ user }) => {
  await prisma.bitacora.create({
    data: {
      usuarioId: user.id,
      usuarioRol: 'USUARIO',
      accion: 'ACTUALIZAR',
      entidad: 'Usuario',
      entidadId: user.id,
      motivo: 'Restablecimiento de contraseña (Better Auth)',
      valorNuevo: { evento: 'password_reset' },
    },
  });
};

export function registerAuthCallbacks(callbacks: {
  sendResetPassword: SendResetPasswordHandler;
  onPasswordReset: OnPasswordResetHandler;
}): void {
  sendResetPasswordHandler = callbacks.sendResetPassword;
  onPasswordResetHandler = callbacks.onPasswordReset;
}

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: 'postgresql',
  }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL || 'http://localhost:3002',
  basePath: '/api/auth',
  // Expone /api/auth/open-api/generate-schema y la referencia Scalar en
  // /api/auth/reference; el esquema generado se fusiona con Swagger en main.ts.
  plugins: [openAPI()],
  trustedOrigins: [process.env.FRONTEND_URL || 'http://localhost:5173'],
  emailAndPassword: {
    enabled: true,
    resetPasswordTokenExpiresIn: 900, // 15 minutos
    async sendResetPassword({ user, url }) {
      await sendResetPasswordHandler({
        user: { email: user.email, name: user.name ?? 'Usuario' },
        url,
      });
    },
    async onPasswordReset({ user }) {
      await onPasswordResetHandler({ user });
    },
  },
});
