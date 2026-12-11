// src/app.module.ts

import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ConfigModule } from '@nestjs/config';
import { BeneficiariesModule } from './beneficiaries/beneficiaries.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      expandVariables: true,
    }),
    BeneficiariesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
