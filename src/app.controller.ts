// src/app.controller.ts
// Expose the API greeting and describe its response in OpenAPI.

import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AppService } from './app.service.js';

@ApiTags('status')
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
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
