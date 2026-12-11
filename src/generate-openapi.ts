// src/generate-openapi.ts

import { mkdir, writeFile } from 'node:fs/promises';
import { NestFactory } from '@nestjs/core';
import { format } from 'prettier';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { createOpenApiDocument } from './common/swagger/swagger-config.js';

const app = await NestFactory.create<NestExpressApplication>(AppModule, {
  logger: false,
});
try {
  configureApp(app);
  const document = createOpenApiDocument(app);
  const directory = new URL('../docs/', import.meta.url);
  await mkdir(directory, { recursive: true });
  await writeFile(
    new URL('openapi.json', directory),
    await format(JSON.stringify(document, null, 2), { parser: 'json' }),
  );
} finally {
  await app.close();
}
