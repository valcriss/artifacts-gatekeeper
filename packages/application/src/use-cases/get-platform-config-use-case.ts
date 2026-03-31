import type { PlatformConfigDto } from "../dto/platform-config.js";
import type { PlatformConfigRepository } from "../ports/platform-config-repository.js";

export class GetPlatformConfigUseCase {
  constructor(
    private readonly configs: PlatformConfigRepository,
    private readonly defaults: Omit<PlatformConfigDto, "updatedAt" | "updatedBy">
  ) {}

  async execute(): Promise<PlatformConfigDto> {
    const current = await this.configs.get();
    const source = current ? "database" : "environment";
    const mode = current?.mode ?? this.defaults.mode;
    console.info(JSON.stringify({
      scope: "platform",
      event: "platform.mode.read",
      source,
      mode,
      updatedBy: current?.updatedBy ?? null
    }));
    return {
      mode,
      features: this.defaults.features,
      updatedAt: current?.updatedAt ?? null,
      updatedBy: current?.updatedBy ?? null
    };
  }
}
