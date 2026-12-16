import { Injectable, type ExecutionContext } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { AuthUser } from '../decorators/auth-user.js';

/** Share a quota across sessions of one account, never across accounts. */
@Injectable()
export class ClientThrottlerGuard extends ThrottlerGuard {
  protected override generateKey(
    context: ExecutionContext,
    ip: string,
    name: string,
  ): string {
    const { user } = context.switchToHttp().getRequest<{ user?: AuthUser }>();
    const tracker = user ? `user:${user.id}` : `ip:${ip}`;
    return super.generateKey(context, tracker, name);
  }
}
