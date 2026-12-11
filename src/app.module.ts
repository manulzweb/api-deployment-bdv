// src/app.module.ts

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AcademicPeriodsModule } from './academic-periods/academic-periods.module.js';
import { IesModule } from './ies/ies.module.js';
import { AuthModule } from './auth/index.js';
import { BeneficiariesModule } from './beneficiaries/beneficiaries.module.js';
import configuration from './common/configuration/configuration.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),
    // forRoot() lee BETTER_AUTH_* y DATABASE_URL: ConfigModule debe ir antes.
    AuthModule.forRoot(),
    BeneficiariesModule,
    IesModule,
    AcademicPeriodsModule,
  ],
})
export class AppModule {}
