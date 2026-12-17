import { Injectable } from '@nestjs/common';
import { IesStatus, Role, UserStatus } from '../../../common/enums/index.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { DeadlineRecipientDao } from './deadline-recipient.dao.js';

/** Reads recipients from the public user and IES tables. */
@Injectable()
export class PrismaDeadlineRecipientDao extends DeadlineRecipientDao {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  findActiveOperators() {
    return this.prisma.user
      .findMany({
        where: {
          role: Role.IES_OPERATOR,
          status: UserStatus.ACTIVE,
          iesId: { not: null },
          ies: { status: { not: IesStatus.INACTIVE } },
        },
        select: { email: true, name: true, iesId: true },
        orderBy: [{ iesId: 'asc' }, { id: 'asc' }],
      })
      .then((rows) =>
        rows.flatMap((row) =>
          row.iesId
            ? [
                {
                  email: row.email,
                  name: row.name,
                  iesId: row.iesId,
                },
              ]
            : [],
        ),
      );
  }
}
