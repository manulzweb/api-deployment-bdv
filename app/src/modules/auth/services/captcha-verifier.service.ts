import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { captcha } from 'better-auth/plugins';
import type { AuthContext } from 'better-auth';
import { CLIENT_IP_HEADER } from '../../../common/utils/client-ip.js';
import type { AuthConfig } from '../config/auth.config.js';
import type { BetterAuth } from '../config/better-auth.config.js';
import { AUTH_CONFIG, BETTER_AUTH } from '../constants/auth.tokens.js';

/** Header the plugin reads the answer of the widget from. */
export const CAPTCHA_HEADER = 'x-captcha-response';

export interface CaptchaAttempt {
  answer: string | undefined;
  ip: string;
}

/** The better-auth routes the captcha plugin protects. */
type ProtectedPath = '/sign-in/email' | '/request-password-reset';

/**
 * Applies the better-auth captcha plugin to our own routes. The plugin only
 * runs on requests to /api/auth/*: calls through `auth.api.*`, as the ones of
 * /api/v1/auth, skip it.
 */
@Injectable()
export class CaptchaVerifier {
  private readonly plugin;

  constructor(
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
    @Inject(BETTER_AUTH) private readonly auth: BetterAuth,
  ) {
    this.plugin = config.captcha ? captcha(config.captcha) : null;
  }

  /** Throws unless the captcha is off or the request carries a solved one. */
  async assertSolved(
    path: ProtectedPath,
    { answer, ip }: CaptchaAttempt,
  ): Promise<void> {
    if (!this.plugin) return;
    const headers = new Headers({ [CLIENT_IP_HEADER]: ip });
    if (answer) headers.set(CAPTCHA_HEADER, answer);

    const result = await this.plugin.onRequest(
      new Request(`${this.config.baseURL}/api/auth${path}`, {
        method: 'POST',
        headers,
      }),
      // The plugin reads only the options and the logger of the context.
      (await this.auth.$context) as unknown as AuthContext,
    );
    if (result?.response) throw await toException(result.response);
  }
}

/** The plugin answers 500 when it cannot reach the captcha provider. */
async function toException(response: Response): Promise<HttpException> {
  const { code, message } = (await response.json()) as {
    code: string;
    message: string;
  };
  if (response.status >= 500) {
    return new HttpException(
      {
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        code: 'CAPTCHA_UNAVAILABLE',
        message: 'The captcha could not be verified. Try again later.',
      },
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }
  return new HttpException(
    { statusCode: response.status, code, message },
    response.status,
  );
}
