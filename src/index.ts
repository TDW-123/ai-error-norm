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

export {
  anthropicNormalizer, bedrockNormalizer, createDefaultProviders, deepseekNormalizer, geminiNormalizer, openaiNormalizer,
} from './providers/registry.js';
export type { AIErrorCategory, NormalizedAIError, ProviderNormalizer, RawErrorInput } from './providers/types.js';
