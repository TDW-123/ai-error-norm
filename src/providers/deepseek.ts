import { openaiNormalizer } from './openai.js';
import { defaultAction, isRecord } from './types.js';
import type { ProviderNormalizer } from './types.js';

function isBalanceError(code: unknown, message: unknown): boolean {
  return (typeof code === 'string' && /^insufficient_balance$/i.test(code))
    || (typeof message === 'string' && /\binsufficient balance\b/i.test(message));
}

export const deepseekNormalizer: ProviderNormalizer = {
  name: 'deepseek',
  detect(input) {
    if (!isRecord(input.body) || !isRecord(input.body['error'])) return false;
    const error = input.body['error'];
    const provider = input.body['provider'] ?? error['provider'];
    if (typeof provider === 'string') return provider.toLowerCase() === 'deepseek';
    return (input.status === 402 && isBalanceError(error['code'], error['message']))
      || Object.keys(input.headers ?? {}).some((key) => /^x-deepseek-/i.test(key));
  },
  normalize(input) {
    const normalized = openaiNormalizer.normalize(input);
    const error = isRecord(input.body) && isRecord(input.body['error']) ? input.body['error'] : {};
    const message = typeof error['message'] === 'string' ? error['message'] : (input.message ?? 'DeepSeek API error');
    const result = { ...normalized, provider: 'deepseek', message };
    if (input.status !== 402 && !isBalanceError(normalized.code, message)) return result;
    return {
      ...result,
      category: 'quota_exceeded',
      retryable: false,
      suggestedAction: defaultAction('quota_exceeded'),
    };
  },
};
