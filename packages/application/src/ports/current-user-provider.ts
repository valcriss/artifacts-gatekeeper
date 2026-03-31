export interface CurrentUser {
  email: string;
  role: "guest" | "admin";
}

export interface CurrentUserProvider {
  getCurrentUser(): Promise<CurrentUser>;
}

