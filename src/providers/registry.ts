import { anthropicNormalizer } from './anthropic.js';
import { bedrockNormalizer } from './bedrock.js';
import { deepseekNormalizer } from './deepseek.js';
import { geminiNormalizer } from './gemini.js';
import { openaiNormalizer } from './openai.js';
import type { ProviderNormalizer } from './types.js';

export function createDefaultProviders(): ProviderNormalizer[] {
  return [anthropicNormalizer, geminiNormalizer, bedrockNormalizer, deepseekNormalizer, openaiNormalizer];
}

export { anthropicNormalizer, bedrockNormalizer, deepseekNormalizer, geminiNormalizer, openaiNormalizer };
export type { AIErrorCategory, NormalizedAIError, ProviderNormalizer, RawErrorInput } from './types.js';
