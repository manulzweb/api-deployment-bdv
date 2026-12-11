// src/app.service.ts

import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  /** Returns the API greeting. */
  getHello(): string {
    return 'Hello World!';
  }
}
