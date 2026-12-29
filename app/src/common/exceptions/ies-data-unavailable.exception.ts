import { ServiceUnavailableException } from '@nestjs/common';

const IES_DATA_UNAVAILABLE = 'IES_DATA_UNAVAILABLE';

/**
 * An answer would be missing the data of an IES that already worked, because
 * its migration is pending or failed. No figure is better than a partial one.
 */
export class IesDataUnavailableException extends ServiceUnavailableException {
  constructor(readonly iesIds: string[]) {
    super({
      statusCode: 503,
      error: 'Service Unavailable',
      errorCode: IES_DATA_UNAVAILABLE,
      message: `The data of these IES is temporarily unavailable: ${iesIds.join(', ')}. Try again later.`,
      iesIds,
    });
  }
}
