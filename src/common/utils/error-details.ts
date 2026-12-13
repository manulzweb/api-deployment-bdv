/**
 * Builds a safe, technical error description for logs.
 *
 * SMTP failures can include recipient addresses or reset URLs in their
 * messages. This helper keeps only the technical signals (name, code, command,
 * response code) and redacts e-mails, URLs and reset tokens before logging.
 */
// Matches whole runs of e-mail characters, so long texts are scanned only once.
const EMAIL_CHARACTERS_PATTERN = /[A-Z0-9._%+@-]+/gi;
const URL_PATTERN = /https?:\/\/\S+/gi;
const RESET_TOKEN_PATTERN = /reset-password:\S+/gi;

interface ErrorLike {
  name?: unknown;
  code?: unknown;
  command?: unknown;
  responseCode?: unknown;
  errno?: unknown;
  syscall?: unknown;
  message?: unknown;
}

function asString(value: unknown): string | undefined {
  if (typeof value === 'string' && value.length > 0) return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
}

/** Redacts any run with an "@": hiding too much is safer than leaking an e-mail. */
function redactEmail(text: string): string {
  return text.includes('@') ? '[email]' : text;
}

function sanitize(value: string): string {
  return value
    .replace(EMAIL_CHARACTERS_PATTERN, redactEmail)
    .replace(URL_PATTERN, '[url]')
    .replace(RESET_TOKEN_PATTERN, '[reset-token]');
}

export function describeError(error: unknown): string {
  const candidate =
    error && typeof error === 'object' ? (error as ErrorLike) : undefined;

  const parts: string[] = [];
  const name = asString(candidate?.name);
  const code = asString(candidate?.code);
  const command = asString(candidate?.command);
  const errno = asString(candidate?.errno);
  const syscall = asString(candidate?.syscall);
  const responseCode = asString(candidate?.responseCode);

  if (name) parts.push(name);
  if (code) parts.push(`code=${code}`);
  if (command) parts.push(`command=${command}`);
  if (errno && errno !== code) parts.push(`errno=${errno}`);
  if (syscall) parts.push(`syscall=${syscall}`);
  if (responseCode) parts.push(`responseCode=${responseCode}`);

  const message = asString(candidate?.message);
  if (message) parts.push(sanitize(message));

  if (parts.length === 0) {
    return typeof error === 'string' ? sanitize(error) : 'unknown error';
  }

  return parts.join(' | ');
}
