import type { Prisma } from '../../generated/prisma/client.js';

// Matched as substrings of the key without separators, in lowercase:
// `token` also covers refreshToken, accessToken, tokenHash, etc.
const SENSITIVE_KEYS = [
  'password',
  'secret',
  'token',
  'authorization',
  'apikey',
  'cookie',
];
const MAX_DEPTH = 8;
const MAX_STRING_LENGTH = 10_000;

/**
 * Copies a value so it can be stored as JSON in the audit log:
 * - redacts credentials and tokens
 * - turns Date and BigInt into strings
 * - cuts circular references and binaries
 * - limits the depth and the length of strings
 */
export function sanitizeAuditValue(
  value: unknown,
  depth = 0,
  seen = new WeakSet<object>(),
): unknown {
  if (depth > MAX_DEPTH) return '[TRUNCATED]';
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'string') return truncate(value);
  if (typeof value !== 'object') return value;
  if (value instanceof Uint8Array) return '[BINARY_REDACTED]';
  if (seen.has(value)) return '[CIRCULAR]';
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) =>
      item === undefined ? null : sanitizeAuditValue(item, depth + 1, seen),
    );
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(([, content]) => content !== undefined)
      .map(([key, content]) => [
        key,
        isSensitive(key)
          ? '[REDACTED]'
          : sanitizeAuditValue(content, depth + 1, seen),
      ]),
  );
}

function truncate(value: string): string {
  return value.length > MAX_STRING_LENGTH
    ? `${value.slice(0, MAX_STRING_LENGTH)}...[TRUNCATED]`
    : value;
}

function isSensitive(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, '');
  return SENSITIVE_KEYS.some((sensitive) => normalized.includes(sensitive));
}

/** Sanitized JSON for an audit column; `null` and `undefined` store nothing. */
export function toAuditJson(value: unknown): Prisma.InputJsonValue | undefined {
  return value === undefined || value === null
    ? undefined
    : (sanitizeAuditValue(value) as Prisma.InputJsonValue);
}
