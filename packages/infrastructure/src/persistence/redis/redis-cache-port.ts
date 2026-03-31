import type { RedisJsonStore } from "./redis-json-store.js";

export class RedisCachePort {
  constructor(private readonly store: RedisJsonStore) {}

  get(key: string) {
    return this.store.get(key);
  }

  set(key: string, value: Record<string, unknown>, ttl: number) {
    return this.store.set(key, value, ttl);
  }

  delete(key: string) {
    return this.store.delete(key);
  }
}
