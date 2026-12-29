import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { normalizeAIError } from '../dist/index.mjs';

const require = createRequire(import.meta.url);

test('normalizes OpenAI, Anthropic, Gemini, and Bedrock errors uniformly', () => {
  const oa = normalizeAIError({
    status: 400,
    body: { error: { type: 'invalid_request_error', code: 'context_length_exceeded', message: 'Maximum context length exceeded', param: 'messages' } },
  });
  assert.equal(oa.provider, 'openai');
  assert.equal(oa.category, 'context_overflow');
  assert.equal(oa.retryable, false);

  const ant = normalizeAIError({
    status: 429,
    headers: { 'Retry-After': '3' },
    body: { type: 'error', error: { type: 'rate_limit_error', message: 'Rate limit exceeded' } },
  });
  assert.equal(ant.provider, 'anthropic');
  assert.equal(ant.category, 'rate_limit');
  assert.equal(ant.retryable, true);
  assert.equal(ant.retryAfterMs, 3000);

  const gem = normalizeAIError({
    status: 429,
    body: { error: { status: 'RESOURCE_EXHAUSTED', message: 'Quota exhausted' } },
  });
  assert.equal(gem.provider, 'gemini');
  assert.equal(gem.category, 'rate_limit');

  const cjs = require('../dist/index.cjs');
  const bed = cjs.normalizeAIError({ name: 'AccessDeniedException', message: 'No access to model' });
  assert.equal(bed.provider, 'bedrock');
  assert.equal(bed.category, 'permission');
  assert.equal(bed.retryable, false);
});

test('detects DeepSeek balance errors before the OpenAI-compatible shape', () => {
  const body = { error: { type: 'unknown', message: 'Insufficient Balance', param: null, code: 'invalid_request_error' } };
  const err = normalizeAIError({ status: 402, body });
  assert.equal(err.provider, 'deepseek');
  assert.equal(err.category, 'quota_exceeded');
  assert.equal(err.retryable, false);
  assert.equal(err.code, 'invalid_request_error');
  assert.equal(err.message, 'Insufficient Balance');
  assert.equal(err.raw, body);
  assert.match(err.suggestedAction, /top up/i);
});

test('distinguishes DeepSeek rate limits from exhausted credits', () => {
  const options = { provider: 'deepseek' };
  const limited = normalizeAIError({
    status: 429, headers: { 'Retry-After': '2' },
    body: { error: { message: 'Rate limit reached', type: 'requests' } },
  }, options);
  assert.equal(limited.provider, 'deepseek');
  assert.equal(limited.category, 'rate_limit');
  assert.equal(limited.retryable, true);
  assert.equal(limited.retryAfterMs, 2000);

  for (const input of [{ status: 402 }, { code: 'insufficient_balance' }, { status: 429, code: 'insufficient_quota' }]) {
    const err = normalizeAIError(input, options);
    assert.equal(err.category, 'quota_exceeded');
    assert.equal(err.retryable, false);
  }
});

test('keeps ambiguous compatible errors with OpenAI unless DeepSeek is identified', () => {
  const body = { error: { type: 'invalid_request_error', code: 'context_length_exceeded' } };
  const input = { body, headers: { 'x-ds-trace': '123' } };
  assert.equal(normalizeAIError(input).provider, 'openai');
  const err = normalizeAIError({ body: { ...body, provider: 'deepseek' } });
  assert.equal(err.provider, 'deepseek');
  assert.equal(err.category, 'context_overflow');
});
