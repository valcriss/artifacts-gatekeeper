import type { PrismaClient } from "@prisma/client";
import { hashPassword } from "./password.js";

export class LocalAuthService {
  constructor(private readonly prisma: PrismaClient) {}

  async verifyCredentials(email: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) return null;
    if (user.password !== hashPassword(password)) return null;
    return { email: user.email, role: user.role };
  }
}

