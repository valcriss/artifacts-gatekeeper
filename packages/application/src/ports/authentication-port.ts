import type { AuthUserDto } from "../dto/auth-session.js";

export interface AuthenticationPort {
  verifyCredentials(email: string, password: string): Promise<AuthUserDto | null>;
}
