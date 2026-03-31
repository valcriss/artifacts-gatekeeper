import type { AuthSessionDto } from "../dto/auth-session.js";
import type { AuthenticationPort } from "../ports/authentication-port.js";
import type { SessionTokenPort } from "../ports/session-token-port.js";

export class LoginUseCase {
  constructor(
    private readonly auth: AuthenticationPort,
    private readonly tokens: SessionTokenPort
  ) {}

  async execute(input: { email: string; password: string }): Promise<AuthSessionDto | null> {
    const user = await this.auth.verifyCredentials(input.email, input.password);
    if (!user) return null;
    return {
      token: await this.tokens.sign(user),
      user
    };
  }
}
