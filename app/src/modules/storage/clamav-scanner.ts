// cspell:words clamd INSTREAM
import { connect } from 'node:net';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MalwareScanner,
  MalwareScannerUnavailableError,
  type MalwareScanResult,
} from '../../common/ports/malware-scanner.js';
import {
  CLAMAV_HOST_ENV,
  CLAMAV_PORT_ENV,
  CLAMAV_TIMEOUT_MS,
  DEFAULT_CLAMAV_PORT,
} from '../../config/malware-scan.js';

/** clamd reads the stream in chunks; each one is sent with its length. */
const CHUNK_BYTES = 64 * 1024;
/** Longest reply accepted from clamd: a status line. */
const MAX_REPLY_BYTES = 4096;

export interface ClamAvAddress {
  host: string;
  port: number;
  timeoutMs: number;
}

/**
 * Sends the file to a clamd daemon with the INSTREAM command and reads its
 * verdict. Anything but "OK" or "<signature> FOUND" (an error, a timeout, a
 * closed connection) throws, so the upload is refused: it fails closed.
 */
export async function scanWithClamAv(
  content: Buffer,
  { host, port, timeoutMs }: ClamAvAddress,
): Promise<MalwareScanResult> {
  const reply = await new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    const socket = connect({ host, port });
    const fail = (reason: string) => {
      socket.destroy();
      reject(new MalwareScannerUnavailableError(reason));
    };
    socket.setTimeout(timeoutMs, () => fail(`no answer in ${timeoutMs} ms`));
    socket.on('error', (error) => fail(error.message));
    socket.on('data', (data: Buffer) => {
      size += data.length;
      if (size > MAX_REPLY_BYTES) return fail('reply too long');
      chunks.push(data);
    });
    socket.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    socket.on('connect', () => {
      // "z" commands end with a null byte, and so do their replies.
      socket.write('zINSTREAM\0');
      for (let at = 0; at < content.length; at += CHUNK_BYTES) {
        const chunk = content.subarray(at, at + CHUNK_BYTES);
        const length = Buffer.alloc(4);
        length.writeUInt32BE(chunk.length);
        socket.write(length);
        socket.write(chunk);
      }
      socket.end(Buffer.alloc(4));
    });
  });
  return parseClamAvReply(reply);
}

/** "stream: OK" or "stream: <signature> FOUND"; anything else is an error. */
export function parseClamAvReply(reply: string): MalwareScanResult {
  const line = reply.replace(/\0+$/, '').trim();
  if (line === 'stream: OK') return { clean: true };
  const found = /^stream: (.+) FOUND$/.exec(line);
  if (found) return { clean: false, signature: found[1] };
  throw new MalwareScannerUnavailableError(
    `unexpected reply "${line.slice(0, 200)}"`,
  );
}

/**
 * The scanner of the API. Without CLAMAV_HOST it only works outside
 * production, where every file is let through with a warning; in production
 * the API does not start without it.
 */
@Injectable()
export class ClamAvScanner extends MalwareScanner {
  private readonly logger = new Logger(ClamAvScanner.name);
  private readonly address: ClamAvAddress | null;

  constructor(config: ConfigService) {
    super();
    const host = config.get<string>(CLAMAV_HOST_ENV)?.trim();
    if (!host) {
      if (config.get<string>('NODE_ENV') === 'production') {
        throw new Error(
          `${CLAMAV_HOST_ENV} is required in production: uploads must be scanned.`,
        );
      }
      this.address = null;
      return;
    }
    const port = Number(
      config.get<string>(CLAMAV_PORT_ENV) ?? DEFAULT_CLAMAV_PORT,
    );
    if (!Number.isInteger(port) || port <= 0 || port > 65_535) {
      throw new Error(`${CLAMAV_PORT_ENV} must be a TCP port.`);
    }
    this.address = { host, port, timeoutMs: CLAMAV_TIMEOUT_MS };
  }

  async scan(content: Buffer): Promise<MalwareScanResult> {
    if (!this.address) {
      this.logger.warn(
        `${CLAMAV_HOST_ENV} is not set: the file was stored without a malware scan.`,
      );
      return { clean: true };
    }
    return scanWithClamAv(content, this.address);
  }
}
