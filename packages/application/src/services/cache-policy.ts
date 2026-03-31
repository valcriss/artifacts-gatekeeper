export const CACHE_TTLS = {
  metadata: 600,
  decision: 86400,
  resolution: 1800
} as const;

export const cacheKeys = {
  metadata: (ecosystem: string, name: string) => `gk:meta:${ecosystem}:${name}`,
  decision: (ecosystem: string, name: string, version: string) =>
    `gk:decision:${ecosystem}:${name}:${version}`,
  resolution: (ecosystem: string, name: string, requested = "latest") =>
    `gk:resolve:${ecosystem}:${name}:${requested}`,
  lock: (ecosystem: string, name: string, version: string) =>
    `gk:lock:${ecosystem}:${name}:${version}`
};
