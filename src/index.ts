import { createDefaultProviders } from './providers/registry.js';
import { classifyGeneric, defaultAction, isRetryableCategory, parseRetryAfterMs } from './providers/types.js';
import type { NormalizedAIError, ProviderNormalizer, RawErrorInput } from './providers/types.js';

export function normalizeAIError(
  input: RawErrorInput,
  options: { readonly provider?: string | undefined; readonly providers?: readonly ProviderNormalizer[] | undefined } = {},
): NormalizedAIError {
  const providers = options.providers ?? createDefaultProviders();
  if (options.provider) {
    const chosen = providers.find((p) => p.name.toLowerCase() === options.provider?.toLowerCase());
    if (chosen) return chosen.normalize(input);
  }
  const detected = providers.find((p) => p.detect(input));
  if (detected) return detected.normalize(input);

  const message = input.message ?? 'Unknown AI provider error';
  const category = classifyGeneric(input.status, `${input.code ?? ''} ${message}`);
  return {
    provider: options.provider ?? 'unknown',
    category,
    status: input.status,
    code: input.code,
    message,
    retryable: isRetryableCategory(category),
    retryAfterMs: parseRetryAfterMs(input.headers),
    suggestedAction: defaultAction(category),
    raw: input.body ?? input,
  };
}

/** Full-jitter backoff in milliseconds. Attempt zero is the first retry. */
export function computeRetryDelayMs(
  error: Pick<NormalizedAIError, 'retryable' | 'retryAfterMs'>,
  attempt = 0,
  options: { readonly baseDelayMs?: number; readonly maxDelayMs?: number; readonly random?: () => number } = {},
): number | undefined {
  if (!error.retryable) return undefined;
  const { baseDelayMs = 1000, maxDelayMs = 30000, random = Math.random } = options;
  const minimum = error.retryAfterMs ?? 0;
  if (!Number.isSafeInteger(attempt) || attempt < 0) throw new RangeError('attempt must be a non-negative integer');
  if (!Number.isSafeInteger(minimum) || minimum < 0) throw new RangeError('invalid retryAfterMs');
  if (!Number.isSafeInteger(baseDelayMs) || baseDelayMs <= 0 ||
      !Number.isSafeInteger(maxDelayMs) || maxDelayMs <= 0) {
    throw new RangeError('baseDelayMs and maxDelayMs must be positive integers');
  }

  const sample = random();
  if (!(sample >= 0 && sample < 1)) throw new RangeError('random must return a number in [0, 1)');
  const window = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
  // Cap the local backoff, never the wait requested by the provider.
  return Math.max(minimum, Math.floor(sample * window));
}

export {
  anthropicNormalizer, bedrockNormalizer, createDefaultProviders, geminiNormalizer, openaiNormalizer,
} from './providers/registry.js';
export type { AIErrorCategory, NormalizedAIError, ProviderNormalizer, RawErrorInput } from './providers/types.js';
