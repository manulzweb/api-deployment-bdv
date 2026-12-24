import { applyDecorators } from '@nestjs/common';
import {
  ApiForbiddenResponse,
  ApiHeader,
  ApiServiceUnavailableResponse,
} from '@nestjs/swagger';

/** Documents a route that asks for a solved captcha when the server has it on. */
export const ApiCaptcha = (): MethodDecorator =>
  applyDecorators(
    ApiHeader({
      name: 'X-Captcha-Response',
      required: false,
      description:
        'Answer of the captcha widget, valid once. Required when the server has the captcha on.',
    }),
    ApiForbiddenResponse({
      description: '`VERIFICATION_FAILED`: the provider rejected the captcha.',
    }),
    ApiServiceUnavailableResponse({
      description:
        '`CAPTCHA_UNAVAILABLE`: the captcha provider could not be reached.',
    }),
  );
