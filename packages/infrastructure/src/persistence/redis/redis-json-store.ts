import type { Redis } from "ioredis";

export class RedisJsonStore {
  constructor(private readonly redis: Redis) {}

  async get(key: string) {
    const value = await this.redis.get(key);
    return value ? (JSON.parse(value) as Record<string, unknown>) : null;
  }

  async set(key: string, value: Record<string, unknown>, ttl: number) {
    await this.redis.set(key, JSON.stringify(value), "EX", ttl);
  }

  async delete(key: string) {
    await this.redis.del(key);
  }
}
