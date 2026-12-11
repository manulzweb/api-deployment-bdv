// src/app.controller.ts

import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '@nestjs/authentication';
import { AppService } from './app.service.js';

@ApiTags('status')
@Controller()
export class AppController {
  /**
   * Receives the service that provides the API greeting.
   *
   * @param appService - Service injected by NestJS.
   */
  constructor(private readonly appService: AppService) {}

  /** Returns the API greeting for a GET request. */
  @Get()
  @Public()
  @ApiOperation({
    summary: 'Consultar el saludo de la API',
    description: 'Devuelve el saludo de bienvenida del servicio.',
  })
  @ApiOkResponse({
    description: 'Saludo de la API',
    schema: { type: 'string' },
  })
  getHello(): string {
    return this.appService.getHello();
  }
}
