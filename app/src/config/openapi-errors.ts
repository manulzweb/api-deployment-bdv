import type { OpenAPIObject } from '@nestjs/swagger';
import { z } from 'zod';
import { apiErrorSchema } from '../common/schemas/api-error.schema.js';

type Operation = NonNullable<OpenAPIObject['paths'][string]['get']>;
type Responses = Operation['responses'];

const API_ERROR_REF = { $ref: '#/components/schemas/ApiError' };
const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

/**
 * Completes the error documentation of every route: one `ApiError` body for
 * all 4xx responses, 401 on every route that needs a session, and the
 * `Location` header on every 201.
 */
export function documentErrors(document: OpenAPIObject): OpenAPIObject {
  document.components ??= {};
  document.components.schemas = {
    ...document.components.schemas,
    ApiError: z.toJSONSchema(apiErrorSchema, { target: 'openapi-3.0' }),
  } as NonNullable<OpenAPIObject['components']>['schemas'];

  for (const operation of operations(document)) {
    if (operation.security?.length) addUnauthorized(operation.responses);
    useApiErrorBodies(operation.responses);
    addLocationHeader(operation.responses);
  }
  return document;
}

function operations(document: OpenAPIObject): Operation[] {
  return Object.values(document.paths).flatMap((path) =>
    HTTP_METHODS.flatMap((method) => path[method] ?? []),
  );
}

function addUnauthorized(responses: Responses): void {
  responses['401'] ??= { description: 'Missing, invalid or expired session.' };
}

function useApiErrorBodies(responses: Responses): void {
  for (const [code, response] of Object.entries(responses)) {
    if (!code.startsWith('4') || !response || '$ref' in response) continue;
    response.content = { 'application/json': { schema: API_ERROR_REF } };
  }
}

function addLocationHeader(responses: Responses): void {
  const created = responses['201'];
  if (!created || '$ref' in created) return;
  created.headers = {
    ...created.headers,
    Location: {
      description: 'URL of the new resource.',
      schema: { type: 'string' },
    },
  };
}
