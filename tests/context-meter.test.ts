import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseContextUsage } from '../src/chat/contextUsage.ts';

test('reads a used/total pair and its reported percentage', () => {
  assert.deepEqual(parseContextUsage('Context: 12,000 / 200,000 tokens (6.0%)'), {
    used: 12000,
    total: 200000,
    percent: 6,
  });
});

test('computes the percentage when the output only carries a pair', () => {
  assert.deepEqual(parseContextUsage('used 50 of 100 tokens'), { used: 50, total: 100, percent: 50 });
});

test('accepts a bare percentage', () => {
  assert.deepEqual(parseContextUsage('Context window 72% full'), { used: null, total: null, percent: 72 });
});

test('clamps a percentage and rejects output with no number', () => {
  assert.equal(parseContextUsage('140%')?.percent, 100);
  assert.equal(parseContextUsage('Context unavailable'), null);
});
