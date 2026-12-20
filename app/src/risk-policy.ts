import { readFile } from 'node:fs/promises';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { z } from 'zod';
import { PrismaModule } from './database/prisma.module.js';
import { RiskPolicyModule } from './modules/risk/risk-policy.module.js';
import { RiskPolicyService } from './modules/risk/services/risk-policy.service.js';

/** Operations tool for the database administrator. No HTTP server or background workers. */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env', '../.env'] }),
    PrismaModule,
    RiskPolicyModule,
  ],
})
class PolicyCommandModule {}

const scope = z.string().trim().min(1);
const args = z
  .union([
    z.tuple([z.literal('show'), scope]),
    z.tuple([
      z.literal('apply'),
      scope,
      z.string().min(1),
      z.string().trim().min(1).max(500),
    ]),
  ])
  .parse(process.argv.slice(2));
const iesId = args[1] === 'global' ? null : args[1];
const app = await NestFactory.createApplicationContext(PolicyCommandModule, {
  logger: false,
  abortOnError: false,
});
try {
  const service = app.get(RiskPolicyService);
  const result =
    args[0] === 'show'
      ? await service.read(iesId)
      : await service.configure(
          iesId,
          JSON.parse(await readFile(args[2], 'utf8')),
          args[3],
        );
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
} finally {
  await app.close();
}
