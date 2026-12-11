interface ResetUser {
  id: string;
  email: string;
  name: string;
  role: string;
}

export interface PasswordResetCallbacks {
  sendResetPassword(params: { user: ResetUser; url: string }): Promise<void>;
  onPasswordReset(params: { user: ResetUser }): Promise<void>;
}

/**
 * Lets Nest services handle the password reset of a Better Auth instance,
 * which is created before the dependency container exists. PasswordResetNotifier
 * registers the callbacks on startup.
 */
export class PasswordResetHooks implements PasswordResetCallbacks {
  private callbacks?: PasswordResetCallbacks;

  register(callbacks: PasswordResetCallbacks): void {
    this.callbacks = callbacks;
  }

  sendResetPassword(params: { user: ResetUser; url: string }): Promise<void> {
    if (!this.callbacks) {
      throw new Error('Password reset callbacks are not registered.');
    }
    return this.callbacks.sendResetPassword(params);
  }

  async onPasswordReset(params: { user: ResetUser }): Promise<void> {
    await this.callbacks?.onPasswordReset(params);
  }
}

/** Fields of a Better Auth user that the callbacks need. */
export function toResetUser(user: {
  id: string;
  email: string;
  name?: string | null;
}): ResetUser {
  const role = (user as { role?: unknown }).role;
  return {
    id: user.id,
    email: user.email,
    name: user.name ?? 'Usuario',
    role: typeof role === 'string' ? role : 'DESCONOCIDO',
  };
}
