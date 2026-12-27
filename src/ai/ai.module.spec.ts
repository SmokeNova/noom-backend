import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import type { Env } from '../config/env.schema';
import { createTranscriptionProvider } from './ai.module';
import { GatewayTranscriptionProvider } from './gateway-transcription.provider';
import { GeminiTranscriptionProvider } from './gemini-transcription.provider';

const GEMINI = {
  GENAI_API_KEY: 'test-key-0123456789012345',
  GENAI_MODEL: 'gemini-3.6-flash',
  GENAI_TIMEOUT_MS: 120_000,
};
const GATEWAY = {
  AI_GATEWAY_URL: 'https://gateway.example.com',
  AI_GATEWAY_API_KEY: 'sk-cp-test-key-0123456789',
};

const config = (values: Record<string, unknown>) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService<Env, true>;

describe('createTranscriptionProvider', () => {
  it('uses the gateway when both of its settings are present', () => {
    const provider = createTranscriptionProvider(config({ ...GEMINI, ...GATEWAY }));
    expect(provider).toBeInstanceOf(GatewayTranscriptionProvider);
    expect(provider.enabled).toBe(true);
  });

  it('needs no Gemini key once the gateway is configured', () => {
    expect(createTranscriptionProvider(config(GATEWAY)).enabled).toBe(true);
  });

  it('is exactly the Gemini provider when the gateway settings are absent', () => {
    const provider = createTranscriptionProvider(config(GEMINI));
    expect(provider).toBeInstanceOf(GeminiTranscriptionProvider);
    expect(provider.model).toBe('gemini-3.6-flash');
    expect(provider.enabled).toBe(true);
  });

  it('stays switched off with no settings at all', () => {
    expect(createTranscriptionProvider(config({})).enabled).toBe(false);
  });

  /** `ConfigService` falls back to the raw variable when the validated value is unset. */
  it('treats blank gateway settings as absent', () => {
    const blank = { ...GEMINI, AI_GATEWAY_URL: '  ', AI_GATEWAY_API_KEY: '' };
    expect(createTranscriptionProvider(config(blank))).toBeInstanceOf(GeminiTranscriptionProvider);
  });
});
