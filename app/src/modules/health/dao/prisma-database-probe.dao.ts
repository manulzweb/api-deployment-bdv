import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import { DatabaseProbeDao } from './database-probe.dao.js';

@Injectable()
export class PrismaDatabaseProbeDao extends DatabaseProbeDao {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async ping(): Promise<void> {
    await this.prisma.$queryRaw`SELECT 1`;
  }
}
