import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/index.js';

@Module({
  imports: [AuthModule.forRoot()],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
