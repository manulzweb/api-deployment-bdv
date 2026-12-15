import { InternalServerErrorException, Logger } from '@nestjs/common';
import { UnreadableSelfReportError } from '../dao/self-report.dao.js';

const logger = new Logger('SelfReports');

/**
 * Awaits a read of stored reports. Answers in an unknown format are a data
 * defect, not a client error: they answer 500 with a generic message, and the
 * log names only the report id, never its answers.
 */
export async function readStoredReport<T>(read: Promise<T>): Promise<T> {
  try {
    return await read;
  } catch (error) {
    if (!(error instanceof UnreadableSelfReportError)) throw error;
    logger.error(error.message);
    throw new InternalServerErrorException(
      'The stored self-report could not be read.',
    );
  }
}
