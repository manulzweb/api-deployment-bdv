import type { OpenAPIObject } from '@nestjs/swagger';
import { describe, expect, it } from 'vitest';
import { documentErrors } from './openapi-errors.js';

const document = (): OpenAPIObject => ({
  openapi: '3.0.0',
  info: { title: 'Test', version: '1' },
  paths: {
    '/items': {
      post: {
        security: [{ bearer: [] }],
        responses: {
          '201': { description: 'Created.' },
          '409': { description: 'Duplicate.' },
        },
      },
    },
    '/login': {
      post: { responses: { '400': { description: 'Invalid.' } } },
    },
  },
});

describe('documentErrors', () => {
  it('adds 401, one error body and the Location header', () => {
    const result = documentErrors(document());
    const create = result.paths['/items']?.post?.responses;
    const errorBody = {
      'application/json': {
        schema: { $ref: '#/components/schemas/ApiError' },
      },
    };

    expect(result.components?.schemas).toHaveProperty('ApiError');
    expect(create?.['401']).toMatchObject({ content: errorBody });
    expect(create?.['409']).toMatchObject({ content: errorBody });
    expect(create?.['201']).toMatchObject({
      headers: { Location: { schema: { type: 'string' } } },
    });
  });

  it('leaves public routes without 401', () => {
    const responses =
      documentErrors(document()).paths['/login']?.post?.responses;

    expect(responses).not.toHaveProperty('401');
    expect(responses?.['400']).toHaveProperty('content');
  });
});
