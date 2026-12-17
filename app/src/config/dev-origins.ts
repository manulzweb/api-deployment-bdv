/**
 * Outside production, the API trusts the developer's own machine on any port:
 * a frontend on localhost:5173, 3001 or 4321 works without listing it in
 * TRUSTED_ORIGINS. Only loopback hosts over plain HTTP qualify.
 */
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

/** Better Auth patterns for the same origins (it matches `*` against the port). */
export const LOCAL_DEV_ORIGIN_PATTERNS = [
  'http://localhost',
  'http://localhost:*',
  'http://127.0.0.1',
  'http://127.0.0.1:*',
];

/** Whether an Origin header comes from localhost or 127.0.0.1, on any port. */
export function isLocalDevOrigin(origin: string): boolean {
  return LOCAL_ORIGIN.test(origin);
}
