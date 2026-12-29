import { InternalServerErrorException, Logger } from '@nestjs/common';
import type { PrismaService } from '../../../database/prisma.service.js';

const logger = new Logger('TrackingViews');

/** Fails with a clear log when `public.v_tracking_records` is not there. */
export async function assertTrackingViewsExist(
  prisma: PrismaService,
): Promise<void> {
  const [{ found }] = await prisma.$queryRaw<{ found: boolean }[]>`
    SELECT to_regclass('public.v_tracking_records') IS NOT NULL AS found`;
  if (!found) {
    logger.error(
      'Consolidated view public.v_tracking_records is missing; cannot query tracking records across IES schemas.',
    );
    throw new InternalServerErrorException(
      'Consolidated tracking views are not available.',
    );
  }
}
