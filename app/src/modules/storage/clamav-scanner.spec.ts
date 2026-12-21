// cspell:words clamd INSTREAM
import { createServer, type Server, type Socket } from 'node:net';
import type { AddressInfo } from 'node:net';
import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it } from 'vitest';
import { MalwareScannerUnavailableError } from '../../common/ports/malware-scanner.js';
import {
  ClamAvScanner,
  parseClamAvReply,
  scanWithClamAv,
} from './clamav-scanner.js';

/** A fake clamd: collects the INSTREAM chunks and answers with `reply`. */
function fakeClamd(
  reply: ((socket: Socket, received: Buffer) => void) | string,
): Promise<{ server: Server; port: number; received: () => Buffer[] }> {
  const files: Buffer[] = [];
  const server = createServer((socket) => {
    const chunks: Buffer[] = [];
    socket.on('data', (data: Buffer) => {
      chunks.push(data);
      const all = Buffer.concat(chunks);
      // The stream ends with a chunk of length 0.
      if (!all.subarray(-4).equals(Buffer.alloc(4))) return;
      const file = decodeInstream(all);
      if (!file) return;
      files.push(file);
      if (typeof reply === 'string') socket.end(reply);
      else reply(socket, file);
    });
  });
  return new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () =>
      resolve({
        server,
        port: (server.address() as AddressInfo).port,
        received: () => files,
      }),
    ),
  );
}

function decodeInstream(all: Buffer): Buffer | null {
  const command = Buffer.from('zINSTREAM\0');
  if (!all.subarray(0, command.length).equals(command)) return null;
  const parts: Buffer[] = [];
  let at = command.length;
  while (at + 4 <= all.length) {
    const length = all.readUInt32BE(at);
    if (length === 0) return Buffer.concat(parts);
    parts.push(all.subarray(at + 4, at + 4 + length));
    at += 4 + length;
  }
  return null;
}

const servers: Server[] = [];
afterEach(() => {
  for (const server of servers.splice(0)) server.close();
});

const address = (port: number, timeoutMs = 2000) => ({
  host: '127.0.0.1',
  port,
  timeoutMs,
});

describe('parseClamAvReply', () => {
  it('reads a clean and an infected verdict', () => {
    expect(parseClamAvReply('stream: OK\0')).toEqual({ clean: true });
    expect(parseClamAvReply('stream: Eicar-Signature FOUND\0')).toEqual({
      clean: false,
      signature: 'Eicar-Signature',
    });
  });

  it('treats anything else as a scanner failure', () => {
    expect(() =>
      parseClamAvReply('INSTREAM size limit exceeded. ERROR\0'),
    ).toThrow(MalwareScannerUnavailableError);
    expect(() => parseClamAvReply('')).toThrow(MalwareScannerUnavailableError);
  });
});

describe('scanWithClamAv', () => {
  it('sends the whole file in INSTREAM chunks and reads the verdict', async () => {
    const clamd = await fakeClamd('stream: OK\0');
    servers.push(clamd.server);
    const file = Buffer.alloc(200 * 1024, 7);

    await expect(scanWithClamAv(file, address(clamd.port))).resolves.toEqual({
      clean: true,
    });
    expect(clamd.received()).toEqual([file]);
  });

  it('reports the signature of an infected file', async () => {
    const clamd = await fakeClamd('stream: Win.Test.EICAR_HDB-1 FOUND\0');
    servers.push(clamd.server);

    await expect(
      scanWithClamAv(Buffer.from('x'), address(clamd.port)),
    ).resolves.toEqual({ clean: false, signature: 'Win.Test.EICAR_HDB-1' });
  });

  it('fails closed when clamd is down, closes without a verdict or is silent', async () => {
    const closed = await fakeClamd((socket) => socket.end());
    const silent = await fakeClamd(() => undefined);
    servers.push(closed.server, silent.server);
    const down = await fakeClamd('');
    down.server.close();

    for (const target of [
      address(down.port),
      address(closed.port),
      address(silent.port, 200),
    ]) {
      await expect(scanWithClamAv(Buffer.from('x'), target)).rejects.toThrow(
        MalwareScannerUnavailableError,
      );
    }
  });
});

describe('ClamAvScanner', () => {
  const config = (values: Record<string, string>) => new ConfigService(values);

  it('does not start in production without CLAMAV_HOST', () => {
    expect(() => new ClamAvScanner(config({ NODE_ENV: 'production' }))).toThrow(
      /CLAMAV_HOST is required in production/,
    );
  });

  it('lets files through outside production when no host is set', async () => {
    const scanner = new ClamAvScanner(config({ NODE_ENV: 'development' }));

    await expect(scanner.scan(Buffer.from('x'))).resolves.toEqual({
      clean: true,
    });
  });

  it('refuses a port that is not a TCP port', () => {
    expect(
      () =>
        new ClamAvScanner(config({ CLAMAV_HOST: 'clamav', CLAMAV_PORT: 'x' })),
    ).toThrow(/CLAMAV_PORT/);
  });

  it('scans through the configured daemon', async () => {
    const clamd = await fakeClamd('stream: OK\0');
    servers.push(clamd.server);
    const scanner = new ClamAvScanner(
      config({ CLAMAV_HOST: '127.0.0.1', CLAMAV_PORT: String(clamd.port) }),
    );

    await expect(scanner.scan(Buffer.from('file'))).resolves.toEqual({
      clean: true,
    });
  });
});
