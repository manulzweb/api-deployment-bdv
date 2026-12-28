// src/worker.ts

import { ConsoleLogger, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './background/worker.module.js';

// Structured logs in production, as in the API.
const app = await NestFactory.createApplicationContext(WorkerModule, {
  logger: new ConsoleLogger({
    json: process.env['NODE_ENV'] === 'production',
  }),
});
// On SIGTERM the worker finishes the jobs it is running.
app.enableShutdownHooks();
new Logger('Worker').log('Background jobs started: risk, reports, alerts');
