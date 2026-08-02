import { Global, Module } from '@nestjs/common';
import { ProxyGuard } from './guards/proxy.guard';

@Global()
@Module({
  providers: [ProxyGuard],
  exports: [ProxyGuard],
})
export class CommonModule {}
