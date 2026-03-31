import type { AuthUserDto } from "../dto/auth-session.js";

export interface SessionTokenPort {
  sign(user: AuthUserDto): Promise<string>;
}
