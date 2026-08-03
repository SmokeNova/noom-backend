import { Module } from '@nestjs/common';
import { MeController } from './me.controller';
import { UsersService } from './users.service';

/**
 * `AuthModule` and `RateLimitModule` are both `@Global()`, so the guards this
 * controller uses need no import here. `DRIZZLE` comes from the global
 * `DatabaseModule`.
 */
@Module({
  controllers: [MeController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
