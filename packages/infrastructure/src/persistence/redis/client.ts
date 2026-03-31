import { Redis } from "ioredis";

let redisClient: Redis | null = null;

export const getRedisClient = (url: string) => {
  redisClient ??= new Redis(url, { maxRetriesPerRequest: null });
  return redisClient;
};

