import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { computeRetryDelayMs, normalizeAIError } from '../dist/index.mjs';

const retryable = { retryable: true };
const half = { random: () => 0.5 };

test('full jitter grows exponentially from attempt zero and stops at the cap', () => {
  assert.equal(computeRetryDelayMs(retryable, 0, half), 500);
  assert.equal(computeRetryDelayMs(retryable, 1, half), 1000);
  assert.equal(computeRetryDelayMs(retryable, 10000, half), 15000);
  const options = { ...half, baseDelayMs: 200, maxDelayMs: 300 };
  assert.equal(computeRetryDelayMs(retryable, 1, options), 150);
});

test('the normalized server delay is a floor, even beyond the local cap', () => {
  const err = normalizeAIError({ status: 429, headers: { 'Retry-After': '60' } });
  assert.equal(computeRetryDelayMs(err, 0, half), 60000);
  assert.equal(computeRetryDelayMs({ ...retryable, retryAfterMs: 1 }, 0, half), 500);
  assert.equal(computeRetryDelayMs(retryable, 0, { random: () => 0 }), 0);
});

test('a non-retryable error has no delay, not a zero delay', () => {
  const { computeRetryDelayMs: cjsDelay } = createRequire(import.meta.url)('../dist/index.cjs');
  assert.equal(cjsDelay({ retryable: false, retryAfterMs: 500 }, 0), undefined);
  assert.equal(cjsDelay(retryable, 1, half), 1000);
});

test('rejects invalid attempts, timing options and invalid random samples', () => {
  for (const attempt of [-1, 0.5, Infinity, NaN]) {
    assert.throws(() => computeRetryDelayMs(retryable, attempt), RangeError);
  }
  for (const options of [{ baseDelayMs: 0 }, { maxDelayMs: -1 }, { random: () => 1 }, { random: () => NaN }]) {
    assert.throws(() => computeRetryDelayMs(retryable, 0, options), RangeError);
  }
  assert.throws(() => computeRetryDelayMs({ ...retryable, retryAfterMs: Infinity }, 0), RangeError);
});
