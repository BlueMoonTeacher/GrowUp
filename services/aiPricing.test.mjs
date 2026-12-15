import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimateTaskCost, formatWon, usageCostUsd } from '../constants/aiPricing.js';
import { knownGeminiModels } from '../constants/geminiModels.js';

const usage = { inputTokens: 1500, outputTokens: 700, reasoningTokens: 500 };
const dec = new Date('2026-12-31T23:59:59.999Z');
const jan = new Date('2027-01-01T00:00:00Z');
const close = (a, b) => assert.ok(typeof a === 'number' && Math.abs(a - b) < 1e-10, [a, b].join(' vs '));

test('22 students, 10 subjects, one behavior report each match the estimates', () => {
  for (const [model, expected] of [
    ['gpt-6-luna', '194원'], ['gpt-6.1-terra', '1,940원'],
    ['gpt-6.2-sol', '3,881원'], ['gpt-6.3-astra', '15,523원'],
    ['gemini-4-hydrogen', '2,911원'], ['gemini-4-neon', '5,821원'],
    ['gemini-4-carbon', '7,762원'], ['gemini-3.5-flash-lite', '859원'],
  ]) {
    const subjects = estimateTaskCost('subject', model, 220);
    const reports = estimateTaskCost('behavior', model, 22);
    assert.equal(formatWon(subjects + reports), expected);
  }
  close(estimateTaskCost('subject', 'gpt-6.1-terra', 22, 4), 0.132);
  assert.equal(estimateTaskCost('subject', 'gpt-6.1-terra', 0), 0);
  for (const task of ['assessment', 'roster', 'schedule', 'soften']) {
    assert.ok(estimateTaskCost(task, 'gemini-4-hydrogen') > 0);
  }
});

test('catalog prices resolve provider redirects and exact versions, including the 2027 price change', () => {
  for (const model of knownGeminiModels) assert.ok(usageCostUsd(model, usage) > 0);
  for (const model of ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-2.5-pro']) {
    close(usageCostUsd(model, usage, dec), 0.00375);
    close(usageCostUsd(model, usage, jan), 0.0075);
  }
  close(usageCostUsd('models/gemini-4-hydrogen-001', usage), 0.0075);
  close(usageCostUsd('gpt-6.1-terra-2026-12-01', usage), 0.005);
});

test('cache reads and writes replace input rates, reasoning is not counted twice', () => {
  const details = { inputTokens: 1000, cachedTokens: 400, cacheWriteTokens: 200, outputTokens: 200, reasoningTokens: 180 };
  close(usageCostUsd('gpt-6.1-terra', details), (400 + 400 * 0.05 + 200 * 1.25 + 200 * 5) / 1e6);
  close(usageCostUsd('gemini-4-neon', { ...usage, cachedTokens: 500 }), (3000 + 75 + 10500) / 1e6);
});

test('long context charges use per-call thresholds', () => {
  const u = inputTokens => ({ inputTokens, outputTokens: 100 });
  close(usageCostUsd('gpt-6.2-sol', u(272000)), (272000 * 2 + 1000) / 1e6);
  close(usageCostUsd('gpt-6.2-sol', u(272001)), (272001 * 4 + 1500) / 1e6);
  close(usageCostUsd('gemini-3.1-pro-preview', u(200000)), (200000 * 2 + 1200) / 1e6);
  close(usageCostUsd('gemini-3.1-pro-preview', u(200001)), (200001 * 4 + 1800) / 1e6);
});

test('unknown prices, missing usage, zero and sub-won estimates remain distinct', () => {
  assert.equal(estimateTaskCost('subject', 'gpt-6.1-terra-new'), null);
  assert.equal(estimateTaskCost('subject', 'gemini-3.8-flash-tts'), null);
  assert.equal(estimateTaskCost('unlisted', 'gemini-4-neon'), null);
  for (const data of [null, {}, { ...usage, inputTokens: -1 }, { ...usage, cachedTokens: 1600 }]) {
    assert.equal(usageCostUsd('gemini-4-neon', data), null);
  }
  assert.equal(formatWon(null), '단가 미확인');
  assert.equal(formatWon(0), '0원');
  assert.equal(formatWon(0.00001), '1원 미만');
});
