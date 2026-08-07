import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { GovernorModule } from '../governor/governor.module';
import { StorageModule } from '../storage/storage.module';
import { MeController } from './me.controller';
import { UsersService } from './users.service';

/**
 * `AuthModule` and `RateLimitModule` are both `@Global()`, so the guards this
 * controller uses need no import here. `DRIZZLE` comes from the global
 * `DatabaseModule`.
 *
 * `AiModule` is imported for one boolean — whether a provider is configured —
 * which `GET /me` reports as `aiEnabled`. It is on `/me` rather than on a
 * capabilities endpoint of its own because the web app already fetches this on
 * every protected render, and one more field is free where one more request is
 * not (§2.3).
 *
 * `StorageModule` and `GovernorModule` arrived with profile pictures: `/me`
 * signs the avatar key on the way out, and the avatar routes put the object's
 * verified bytes into the same global ledger every recording is accounted for
 * in.
 */
@Module({
  imports: [AiModule, StorageModule, GovernorModule],
  controllers: [MeController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
