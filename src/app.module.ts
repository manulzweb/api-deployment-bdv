import { Module } from '@nestjs/common';
import { AcademicPeriodsModule } from './academic-periods/academic-periods.module.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

@Module({
  imports: [AcademicPeriodsModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
