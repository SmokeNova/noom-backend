import { TranscriptionError, type TranscriptionErrorCode } from './ai.port';

/**
 * The HTTP half of the AI gateway adapter: two OpenAI-compatible calls over
 * `fetch`, and the decision every failure needs — *would a different route fix
 * this?*
 *
 * Nothing here logs, and no error message ever carries a response body, the key,
 * audio or transcript text. A message holds only the step, the HTTP status, the
 * gateway's machine code and its request id, which is what the gateway's own
 * dashboard is searched by.
 */

export class GatewayError extends TranscriptionError {
  constructor(
    code: TranscriptionErrorCode,
    message: string,
    /** True when trying the other route is worth a request. */
    readonly canFallBack: boolean,
  ) {
    super(code, message);
  }
}

/** Every model that could take *this step* is out of quota. The other route may still answer. */
const MODEL_RATE_LIMITS = new Set(['rate_limit_exceeded', 'routing_exhausted', 'quota_exceeded']);
/** The limit is on this app's key (or address), so more requests only add to it. */
const APP_RATE_LIMITS = new Set([
  'app_concurrency_limit',
  'app_rate_limited',
  'app_daily_limit',
  'ip_rate_limited',
]);
const TOO_LARGE = new Set(['body_too_large', 'context_length_exceeded']);

export interface ChatReply {
  content: string;
  /** The model that answered, as reported by the gateway. */
  model: string | null;
}

export interface ChatRequest {
  /** Names the step in error messages, since two steps ask for the same model. */
  step: string;
  model: string;
  messages: unknown[];
  responseSchema: { name: string; schema: unknown };
  timeoutMs: number;
}

export interface TranscribeRequest {
  step: string;
  model: string;
  audio: Buffer;
  filename: string;
  mimeType: string;
  timeoutMs: number;
}

export class GatewayClient {
  private readonly baseUrl: string;

  constructor(
    url: string,
    private readonly apiKey: string,
  ) {
    // Either the gateway's address or its `/v1` base is a reasonable thing to paste.
    this.baseUrl = `${url.replace(/\/+$/, '').replace(/\/v1$/, '')}/v1`;
  }

  /**
   * Always streamed. The gateway abandons a non-streaming answer from a provider
   * after about 25 s, and a long transcript can take longer than that to write.
   */
  async chat(request: ChatRequest): Promise<ChatReply> {
    const { step, timeoutMs } = request;
    const response = await this.send(step, '/chat/completions', timeoutMs, {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: request.model,
        stream: true,
        messages: request.messages,
        response_format: { type: 'json_schema', json_schema: request.responseSchema },
      }),
    });

    try {
      return await readStream(step, response);
    } catch (error) {
      if (error instanceof GatewayError) throw error;
      throw transportError(step, error);
    }
  }

  /** `verbose_json`, because it is the only format that carries timestamps. */
  async transcribe(request: TranscribeRequest): Promise<unknown> {
    const { step, timeoutMs } = request;
    const form = new FormData();
    form.append(
      'file',
      new Blob([new Uint8Array(request.audio)], { type: request.mimeType }),
      request.filename,
    );
    form.append('model', request.model);
    form.append('response_format', 'verbose_json');

    const response = await this.send(step, '/audio/transcriptions', timeoutMs, { body: form });

    try {
      return (await response.json()) as unknown;
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new GatewayError('unusable_output', `${step} did not return JSON.`, true);
      }
      throw transportError(step, error);
    }
  }

  private async send(
    step: string,
    path: string,
    timeoutMs: number,
    init: { headers?: Record<string, string>; body: BodyInit },
  ): Promise<Response> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: { ...init.headers, Authorization: `Bearer ${this.apiKey}` },
        body: init.body,
        // A redirect is never expected, and following one would re-send the audio.
        redirect: 'error',
        // Also bounds reading the body, streamed or not.
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      throw transportError(step, error);
    }

    if (!response.ok) throw await httpError(step, response);
    return response;
  }
}

function transportError(step: string, error: unknown): GatewayError {
  const timedOut = error instanceof Error && error.name === 'TimeoutError';
  return new GatewayError(
    timedOut ? 'timed_out' : 'provider_error',
    timedOut ? `${step} did not answer in time.` : `${step} could not be reached.`,
    true,
  );
}

async function httpError(step: string, response: Response): Promise<GatewayError> {
  const { status } = response;
  const body = (await response.json().catch(() => null)) as ErrorBody | null;
  const code = identifier(body?.error?.code);
  const requestId = identifier(response.headers.get('x-request-id'));
  const message =
    `${step} failed with status ${status}` +
    `${code ? ` (${code})` : ''}${requestId ? `, request ${requestId}` : ''}.`;

  if (status === 413 || TOO_LARGE.has(code)) return new GatewayError('too_large', message, false);
  if (status === 429) {
    // An unrecognised 429 is treated as the app's own: adding requests is the worse mistake.
    return new GatewayError('provider_error', message, MODEL_RATE_LIMITS.has(code));
  }

  const canFallBack =
    status >= 500 ||
    status === 408 ||
    (status === 422 && code === 'no_capable_model') ||
    (status === 400 && code === 'provider_rejected_request');
  return new GatewayError('provider_error', message, canFallBack);
}

/** A failure after the 200 went out arrives as an `error` frame inside the stream. */
function streamError(step: string, error: { code?: unknown; type?: unknown }): GatewayError {
  const code = identifier(error.code);
  const type = identifier(error.type);
  const message = `${step} failed mid-answer (${code || type || 'unknown'}).`;

  if (TOO_LARGE.has(code)) return new GatewayError('too_large', message, false);
  const unfixable =
    APP_RATE_LIMITS.has(code) || type === 'authentication_error' || type === 'permission_error';
  return new GatewayError('provider_error', message, !unfixable);
}

async function readStream(step: string, response: Response): Promise<ChatReply> {
  let content = '';
  let model: string | null = null;
  let finishReason: string | null = null;
  let done = false;

  const consume = (line: string): void => {
    // Blank separators and `: keepalive` comments carry nothing.
    if (!line.startsWith('data:')) return;
    const data = line.slice(5).trim();
    if (data === '[DONE]') {
      done = true;
      return;
    }

    let frame: StreamFrame | null;
    try {
      frame = JSON.parse(data) as StreamFrame | null;
    } catch {
      throw new GatewayError('provider_error', `${step} sent a broken stream.`, true);
    }

    if (frame?.error) throw streamError(step, frame.error);
    if (typeof frame?.model === 'string') model = frame.model;
    const choice = frame?.choices?.[0];
    if (typeof choice?.delta?.content === 'string') content += choice.delta.content;
    if (typeof choice?.finish_reason === 'string') finishReason = choice.finish_reason;
  };

  const decoder = new TextDecoder();
  let pending = '';
  for await (const chunk of response.body ?? []) {
    pending += decoder.decode(chunk, { stream: true });
    const lines = pending.split('\n');
    pending = lines.pop() ?? '';
    for (const line of lines) consume(line.trim());
  }
  consume((pending + decoder.decode()).trim());

  if (!done && finishReason === null) {
    throw new GatewayError('provider_error', `${step} stopped before finishing.`, true);
  }
  // `length` is also how the gateway closes a stream its provider dropped.
  if (finishReason === 'length' || finishReason === 'content_filter') {
    throw new GatewayError('unusable_output', `${step} returned a cut-off answer.`, true);
  }

  return { content, model };
}

/** Lets a gateway-supplied value into a log line only if it looks like a machine identifier. */
function identifier(value: unknown): string {
  return typeof value === 'string' && /^[\w-]{1,64}$/.test(value) ? value : '';
}

interface ErrorBody {
  error?: { code?: unknown };
}

interface StreamFrame {
  error?: { code?: unknown; type?: unknown };
  model?: unknown;
  choices?: { delta?: { content?: unknown }; finish_reason?: unknown }[];
}
