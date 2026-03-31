import { resolveNpmVersion } from "@gatekeeper/domain";
import type { NpmRegistryPort } from "../ports/registry-ports.js";

export class ResolveNpmArtifactUseCase {
  constructor(private readonly npmRegistry: NpmRegistryPort) {}

  async execute(input: { packageName: string; requestedRange?: string }) {
    const metadata = await this.npmRegistry.getPackageMetadata(input.packageName);
    return resolveNpmVersion(
      metadata.name,
      metadata.versions,
      metadata.latest,
      input.requestedRange
    );
  }
}

