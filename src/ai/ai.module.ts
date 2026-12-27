import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema';
import { TRANSCRIPTION_PROVIDER, type TranscriptionProvider } from './ai.port';
import { GatewayTranscriptionProvider } from './gateway-transcription.provider';
import { GeminiTranscriptionProvider } from './gemini-transcription.provider';

/**
 * The AI gateway when both of its settings are present, otherwise Gemini
 * directly. Removing the settings is the whole rollback.
 */
export function createTranscriptionProvider(
  config: ConfigService<Env, true>,
): TranscriptionProvider {
  const url = config.get('AI_GATEWAY_URL', { infer: true })?.trim();
  const apiKey = config.get('AI_GATEWAY_API_KEY', { infer: true })?.trim();
  return url && apiKey
    ? new GatewayTranscriptionProvider(config)
    : new GeminiTranscriptionProvider(config);
}

/**
 * The AI seam (§18's storage pattern, applied to §12).
 *
 * Nothing outside this module names a provider or knows a request shape; callers
 * inject `TRANSCRIPTION_PROVIDER` and get the port.
 */
@Module({
  providers: [
    {
      provide: TRANSCRIPTION_PROVIDER,
      inject: [ConfigService],
      useFactory: createTranscriptionProvider,
    },
  ],
  exports: [TRANSCRIPTION_PROVIDER],
})
export class AiModule {}
