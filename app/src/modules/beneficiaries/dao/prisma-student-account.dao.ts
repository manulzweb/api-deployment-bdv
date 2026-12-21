import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { Role, UserStatus } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { transactionClient } from '../../../database/transaction-client.js';
import {
  StudentAccountDao,
  StudentEmailUniqueViolationError,
  type StudentAccount,
  type AccountToInvite,
  type StudentAccountUpdate,
} from './student-account.dao.js';

const EMAIL_UNIQUE_CONSTRAINT = 'user_email_key';
/** better-auth's identifier prefix of a password reset token. */
const RESET_TOKEN_PREFIX = 'reset-password:';
/**
 * Longest an invitation may hold the account lock: above the whole SMTP
 * budget of MailModule (10 s connection, 10 s greeting, 15 s socket).
 */
const INVITATION_LOCK_TIMEOUT_MS = 60_000;

const emailViolationSchema = z.object({
  driverAdapterError: z.object({
    cause: z.object({
      kind: z.literal('UniqueConstraintViolation'),
      constraint: z.object({ index: z.literal(EMAIL_UNIQUE_CONSTRAINT) }),
    }),
  }),
});

/**
 * Writes public."user" with the transaction of the tenant, so the beneficiary
 * and its account are stored together. There is no password: the student
 * chooses one with the invitation link.
 */
@Injectable()
export class PrismaStudentAccountDao extends StudentAccountDao {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(
    data: { beneficiaryId: string; email: string; name: string; iesId: string },
    tx: Transaction,
  ): Promise<StudentAccount> {
    const client = transactionClient(this.prisma, tx);
    const account = {
      id: randomUUID(),
      email: data.email.toLowerCase(),
      name: data.name,
    };
    try {
      await client.$executeRaw`
      INSERT INTO public."user"
        (id, name, email, "emailVerified", role, status, "iesId", "studentId", "createdAt", "updatedAt")
      VALUES (${account.id}, ${account.name}, ${account.email}, false,
        ${Role.STUDENT}, ${UserStatus.ACTIVE}, ${data.iesId}, ${data.beneficiaryId}, now(), now())
      `;
    } catch (error) {
      if (isEmailUniqueViolation(error))
        throw new StudentEmailUniqueViolationError();
      throw error;
    }
    return account;
  }

  async update(
    data: { beneficiaryId: string; email?: string; name?: string },
    tx: Transaction,
  ): Promise<StudentAccountUpdate | null> {
    const client = transactionClient(this.prisma, tx);
    const email = data.email?.toLowerCase() ?? null;
    try {
      const rows = await client.$queryRaw<StudentAccountUpdate[]>(Prisma.sql`
      WITH previous AS (
        SELECT id, email FROM public."user"
        WHERE "studentId" = ${data.beneficiaryId} AND role = ${Role.STUDENT}
        FOR UPDATE
      )
      UPDATE public."user" AS account
      SET name = COALESCE(${data.name ?? null}, account.name),
          email = COALESCE(${email}, account.email),
          "emailVerified" = CASE
            WHEN lower(COALESCE(${email}, account.email)) <> lower(previous.email)
              THEN false
            ELSE account."emailVerified"
          END,
          "updatedAt" = now()
      FROM previous
      WHERE account.id = previous.id
      RETURNING account.id, account.email, account.name,
        lower(account.email) <> lower(previous.email) AS "emailChanged",
        EXISTS (
          SELECT 1 FROM public.account AS credential
          WHERE credential."userId" = account.id AND credential.password IS NOT NULL
        ) AS "hasPassword"
      `);
      return rows[0] ?? null;
    } catch (error) {
      if (isEmailUniqueViolation(error))
        throw new StudentEmailUniqueViolationError();
      throw error;
    }
  }

  async revokeCredentials(userId: string, tx: Transaction): Promise<void> {
    const client = transactionClient(this.prisma, tx);
    // The invitation and the recovery store the same better-auth reset token,
    // keyed by its prefix and holding the user id as value.
    await client.$executeRaw`
      DELETE FROM public.verification
      WHERE identifier LIKE ${`${RESET_TOKEN_PREFIX}%`} AND value = ${userId}
    `;
    await client.$executeRaw`DELETE FROM public.session WHERE "userId" = ${userId}`;
  }

  async withLockedAccount(
    userId: string,
    work: (account: AccountToInvite | null) => Promise<void>,
  ): Promise<void> {
    await this.prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<AccountToInvite[]>(Prisma.sql`
          SELECT u.id, u.email, u.name,
            EXISTS (
              SELECT 1 FROM public.account AS credential
              WHERE credential."userId" = u.id AND credential.password IS NOT NULL
            ) AS "hasPassword"
          FROM public."user" AS u
          WHERE u.id = ${userId}
          FOR SHARE OF u
        `);
        await work(rows[0] ?? null);
      },
      { timeout: INVITATION_LOCK_TIMEOUT_MS },
    );
  }

  async isEmailInUse(email: string): Promise<boolean> {
    const [row] = await this.prisma.$queryRaw<{ found: boolean }[]>(Prisma.sql`
      SELECT EXISTS (SELECT 1 FROM public."user" WHERE lower(email) = lower(${email})) AS found
    `);
    return row?.found ?? false;
  }
}

/** Raw SQL reports the violated index inside the driver error, not as P2002. */
function isEmailUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    emailViolationSchema.safeParse(error.meta).success
  );
}
