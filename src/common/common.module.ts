import { Global, Module } from '@nestjs/common';
import { ProxyGuard } from './guards/proxy.guard';
import { ErrorReporter } from './observability/error-reporter';

@Global()
@Module({
  providers: [ProxyGuard, ErrorReporter],
  exports: [ProxyGuard, ErrorReporter],
})
export class CommonModule {}
