import type { CurrentUser, CurrentUserProvider } from "@gatekeeper/application";

export class RequestCurrentUserProvider implements CurrentUserProvider {
  constructor(private readonly currentUser: CurrentUser) {}

  getCurrentUser() {
    return Promise.resolve(this.currentUser);
  }
}

