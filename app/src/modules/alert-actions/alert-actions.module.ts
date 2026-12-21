import { Module } from '@nestjs/common';
import { AlertActionsController } from './alert-actions.controller.js';
import { AlertActionsService } from './alert-actions.service.js';
import { AlertActionDao } from './dao/alert-action.dao.js';
import { PrismaAlertActionDao } from './dao/prisma-alert-action.dao.js';

@Module({
  controllers: [AlertActionsController],
  providers: [
    AlertActionsService,
    { provide: AlertActionDao, useClass: PrismaAlertActionDao },
  ],
})
export class AlertActionsModule {}
