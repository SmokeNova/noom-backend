import { Global, Module } from '@nestjs/common';
import { RateLimitGuard } from './ratelimit.guard';
import { RateLimitService } from './ratelimit.service';

@Global()
@Module({
  providers: [RateLimitService, RateLimitGuard],
  exports: [RateLimitService, RateLimitGuard],
})
export class RateLimitModule {}
