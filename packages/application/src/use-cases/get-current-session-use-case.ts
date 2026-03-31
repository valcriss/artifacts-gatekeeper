import type { AuthUserDto } from "../dto/auth-session.js";
import type { CurrentUserProvider } from "../ports/current-user-provider.js";

export class GetCurrentSessionUseCase {
  constructor(private readonly currentUser: CurrentUserProvider) {}

  execute(): Promise<AuthUserDto> {
    return this.currentUser.getCurrentUser();
  }
}
