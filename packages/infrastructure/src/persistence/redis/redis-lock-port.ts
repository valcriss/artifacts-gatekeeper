import type { Redis } from "ioredis";

export class RedisLockPort {
  constructor(private readonly redis: Redis) {}

  async acquire(key: string, ttl: number) {
    const result = await this.redis.set(key, "1", "EX", ttl, "NX");
    return result === "OK";
  }

  async release(key: string) {
    await this.redis.del(key);
  }
}

