import { Controller, Get } from '@nestjs/common';
import { RedisService } from '../../infra/redis/redis.service';

@Controller('health')
export class HealthController {
  constructor(private readonly redisService: RedisService) {}

  @Get()
  async check() {
    const redis = await this.redisService.ping().then(() => 'ok').catch(() => 'unreachable');
    return { status: 'ok', redis, timestamp: new Date().toISOString() };
  }
}
