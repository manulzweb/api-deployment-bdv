import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { IesModule } from './ies/ies.module.js';

@Module({
  imports: [IesModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
