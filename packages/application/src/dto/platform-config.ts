export interface PlatformConfigDto {
  mode: "observation" | "warn" | "enforce";
  features: {
    npm: boolean;
    python: boolean;
    docker: boolean;
  };
  updatedAt: string | null;
  updatedBy: string | null;
}
