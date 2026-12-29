import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiServiceUnavailableResponse } from '@nestjs/swagger';

export const CONSOLIDATED_READ = 'bdv:consolidated-read';

/**
 * `list` adds up or lists data of several IES; `record` looks one up by id
 * without knowing its IES beforehand.
 */
export type ConsolidatedReadKind = 'list' | 'record';

/** Marks a handler that reads the consolidated views (public.v_*). */
export const ConsolidatedRead = (kind: ConsolidatedReadKind = 'list') =>
  applyDecorators(
    SetMetadata(CONSOLIDATED_READ, kind),
    ApiServiceUnavailableResponse({
      description:
        'IES_DATA_UNAVAILABLE: the data of an IES in the query is temporarily unavailable.',
    }),
  );
