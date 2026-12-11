// src/app.module.ts

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/index.js';
import configuration from './common/configuration/configuration.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),
    // forRoot() lee BETTER_AUTH_* y DATABASE_URL: ConfigModule debe ir antes.
    AuthModule.forRoot(),
  ],
})
export class AppModule {}
