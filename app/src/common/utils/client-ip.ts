import { isIPv6 } from 'node:net';

/** Header the API sets itself with the client IP; a value sent by a client is replaced. */
export const CLIENT_IP_HEADER = 'x-client-ip';

/** One spelling per address: IPv4-mapped and abbreviated IPv6 forms collapse. */
export function normalizeIp(ip: string | undefined): string {
  if (!ip) return 'unknown';
  const address = ip.toLowerCase().replace(/^::ffff:(?=\d+\.)/, '');
  if (!isIPv6(address) || address.includes('%')) return address;
  return new URL(`http://[${address}]`).hostname.slice(1, -1);
}
