import { Inject, Injectable, Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from './redis.constants';

const IDEMPOTENCY_TTL_SECONDS = 86_400; // 24h
const LOCK_TTL_MS = 15_000; // 15s

@Injectable()
export class RedisService {
  private readonly logger = new Logger(RedisService.name);

  constructor(@Inject(REDIS_CLIENT) private readonly client: Redis) {}

  async getIdempotentResult<T>(key: string): Promise<T | null> {
    const raw = await this.client.get(`idempotency:${key}`);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async setIdempotentResult<T>(key: string, value: T): Promise<void> {
    await this.client.set(`idempotency:${key}`, JSON.stringify(value), 'EX', IDEMPOTENCY_TTL_SECONDS);
  }

  /**
   * Tenta adquirir um lock distribuído usando SET NX PX.
   * Retorna true se o lock foi adquirido.
   */
  async acquireLock(lockKey: string, lockValue: string, ttlMs = LOCK_TTL_MS): Promise<boolean> {
    const result = await this.client.set(lockKey, lockValue, 'PX', ttlMs, 'NX');
    return result === 'OK';
  }

  /**
   * Libera o lock apenas se pertence a quem o adquiriu (Lua script atômico).
   */
  async releaseLock(lockKey: string, lockValue: string): Promise<void> {
    const script = `
      if redis.call("get", KEYS[1]) == ARGV[1] then
        return redis.call("del", KEYS[1])
      else
        return 0
      end
    `;
    await this.client.eval(script, 1, lockKey, lockValue);
  }

  async ping(): Promise<string> {
    return this.client.ping();
  }
}
