export interface AuthUserDto {
  email: string;
  role: "guest" | "admin";
}

export interface AuthSessionDto {
  token: string;
  user: AuthUserDto;
}
