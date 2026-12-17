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
} from './student-account.dao.js';

const EMAIL_UNIQUE_CONSTRAINT = 'user_email_key';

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
  ): Promise<StudentAccount | null> {
    const client = transactionClient(this.prisma, tx);
    try {
      const rows = await client.$queryRaw<StudentAccount[]>(Prisma.sql`
      UPDATE public."user"
      SET name = COALESCE(${data.name ?? null}, name),
          email = COALESCE(${data.email?.toLowerCase() ?? null}, email),
          "updatedAt" = now()
      WHERE "studentId" = ${data.beneficiaryId} AND role = ${Role.STUDENT}
      RETURNING id, email, name
      `);
      return rows[0] ?? null;
    } catch (error) {
      if (isEmailUniqueViolation(error))
        throw new StudentEmailUniqueViolationError();
      throw error;
    }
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
