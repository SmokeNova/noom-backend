import { Module } from '@nestjs/common';
import { TRANSCRIPTION_PROVIDER } from './ai.port';
import { GeminiTranscriptionProvider } from './gemini-transcription.provider';

/**
 * The AI seam, one adapter wide (§18's storage pattern, applied to §12).
 *
 * Nothing outside this module names Gemini or knows the request shape; callers
 * inject `TRANSCRIPTION_PROVIDER` and get the port. Switching provider is a
 * second file here plus a `useClass`.
 */
@Module({
  providers: [{ provide: TRANSCRIPTION_PROVIDER, useClass: GeminiTranscriptionProvider }],
  exports: [TRANSCRIPTION_PROVIDER],
})
export class AiModule {}
