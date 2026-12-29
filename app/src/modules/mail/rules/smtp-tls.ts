/** Hosts of the mail catcher of development, which offers no TLS. */
const LOCAL_CATCHERS = new Set(['mailpit', 'localhost', '127.0.0.1']);

/**
 * Whether the connection must upgrade to TLS (STARTTLS) before sending. Only a
 * local mail catcher outside production may skip it.
 */
export function requiresTls(connection: {
  host: string;
  secure: boolean;
  nodeEnv: string | undefined;
}): boolean {
  // Implicit TLS is already encrypted from the first byte.
  if (connection.secure) return false;
  if (connection.nodeEnv === 'production') return true;

  return !LOCAL_CATCHERS.has(connection.host);
}
