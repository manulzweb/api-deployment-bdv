import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { BeneficiariesModule } from './beneficiaries/beneficiaries.module.js';

@Module({
  imports: [BeneficiariesModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
