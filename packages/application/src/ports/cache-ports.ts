export interface MetadataCachePort {
  get(key: string): Promise<Record<string, unknown> | null>;
  set(key: string, value: Record<string, unknown>, ttl: number): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface DecisionCachePort {
  get(key: string): Promise<Record<string, unknown> | null>;
  set(key: string, value: Record<string, unknown>, ttl: number): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface ResolutionCachePort {
  get(key: string): Promise<Record<string, unknown> | null>;
  set(key: string, value: Record<string, unknown>, ttl: number): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface LockPort {
  acquire(key: string, ttl: number): Promise<boolean>;
  release(key: string): Promise<void>;
}
