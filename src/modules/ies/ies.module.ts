import { Module } from '@nestjs/common';
import { CommonModule } from '../../common/common.module.js';
import {
  GradingModelAvailability,
  PendingGradingModelAvailability,
} from './grading-model-availability.js';
import { IesController } from './ies.controller.js';
import { IesService } from './ies.service.js';
import { IesDao } from './dao/ies.dao.js';
import { PrismaIesDao } from './dao/prisma-ies.dao.js';

@Module({
  imports: [CommonModule],
  controllers: [IesController],
  providers: [
    IesService,
    { provide: IesDao, useClass: PrismaIesDao },
    {
      provide: GradingModelAvailability,
      useClass: PendingGradingModelAvailability,
    },
  ],
  exports: [IesService],
})
export class IesModule {}
