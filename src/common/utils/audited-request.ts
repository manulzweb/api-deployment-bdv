import { BadRequestException } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthUser } from '../decorators/index.js';

const MIN_REASON_LENGTH = 5;
const MAX_REASON_LENGTH = 500;

// Fields copied from the handler result into the audit entry.
const SUMMARY_FIELDS = [
  'id',
  'status',
  'status',
  'active',
  'activo',
  'role',
  'role',
  'iesId',
  'studentId',
  'studentId',
  'email',
  'name',
  'name',
  'updatedAt',
];

export type AuditedRequest = Request & { user?: AuthUser };

type JsonObject = Record<string, unknown>;

/** Reads `reason` (or `reason`) from the body, which may be mandatory. */
export function readReason(
  body: JsonObject | undefined,
  required = false,
): string | null {
  const raw = body?.['reason'] ?? body?.['reason'];
  const reason = typeof raw === 'string' ? raw.trim() : raw;

  if (reason === undefined || reason === null || reason === '') {
    if (required) {
      throw new BadRequestException(
        `A reason of at least ${MIN_REASON_LENGTH} characters is required.`,
      );
    }
    return null;
  }
  if (typeof reason !== 'string') {
    throw new BadRequestException('The reason must be text.');
  }
  if (required && reason.length < MIN_REASON_LENGTH) {
    throw new BadRequestException(
      `The reason must have at least ${MIN_REASON_LENGTH} characters.`,
    );
  }
  if (reason.length > MAX_REASON_LENGTH) {
    throw new BadRequestException(
      `The reason cannot exceed ${MAX_REASON_LENGTH} characters.`,
    );
  }
  return reason;
}

/** Id of the affected record: the route `:id`, the body or the result. */
export function readEntityId(
  request: AuditedRequest,
  result?: unknown,
): string | null {
  const body = asObject(request.body);
  return firstString(
    request.params?.['id'],
    body?.['id'],
    body?.['entityId'],
    asObject(result)?.['id'],
  );
}

export function readStudentId(
  request: AuditedRequest,
  result: unknown,
): string | null {
  const sources = [asObject(request.body), request.params, asObject(result)];
  return firstString(
    ...sources.flatMap((source) => [
      source?.['studentId'],
      source?.['studentId'],
    ]),
  );
}

/** First address of `X-Forwarded-For`, then `X-Real-IP`, then the socket. */
export function readSourceIp(request: AuditedRequest): string | null {
  const forwarded = request.headers['x-forwarded-for'];
  const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)
    ?.split(',')[0]
    ?.trim();
  const realIp = request.headers['x-real-ip'];
  return firstString(
    first,
    typeof realIp === 'string' ? realIp.trim() : undefined,
    request.ip,
    request.socket?.remoteAddress,
  );
}

/** Body sent by the user plus a summary of the result. */
export function describeChange(
  body: unknown,
  result: unknown,
): JsonObject | undefined {
  const change: JsonObject = {};
  const sent = asObject(body);
  if (sent && Object.keys(sent).length > 0) change['body'] = sent;

  const summary = summarizeResult(result);
  if (summary) change['result'] = summary;

  return Object.keys(change).length > 0 ? change : undefined;
}

/** A list is summarized by its size; a record, by its identifying fields. */
function summarizeResult(result: unknown): JsonObject | undefined {
  if (Array.isArray(result)) return { type: 'list', total: result.length };

  const record = asObject(result);
  if (!record) return undefined;

  const summary = Object.fromEntries(
    SUMMARY_FIELDS.filter((key) => key in record).map((key) => [
      key,
      record[key],
    ]),
  );
  return Object.keys(summary).length > 0 ? summary : undefined;
}

function asObject(value: unknown): JsonObject | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as JsonObject)
    : undefined;
}

function firstString(...candidates: unknown[]): string | null {
  const found = candidates.find(
    (candidate) => typeof candidate === 'string' && candidate.length > 0,
  );
  return (found as string | undefined) ?? null;
}
