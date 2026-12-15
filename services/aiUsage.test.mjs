import assert from 'node:assert/strict';
import test from 'node:test';
import { FieldValue } from 'firebase-admin/firestore';
import { geminiUsage, readUsage, recordUsage } from './aiUsage.mjs';

test('Gemini totals include reasoning and cache hits only once', () => {
  const metadata = { promptTokenCount: 1000, cachedContentTokenCount: 90,
    candidatesTokenCount: 200, thoughtsTokenCount: 50 };
  const expected = { inputTokens: 1000, outputTokens: 250, reasoningTokens: 50, cachedTokens: 90 };
  assert.deepEqual(geminiUsage(metadata), expected);
  assert.deepEqual(geminiUsage({ ...metadata, totalTokenCount: 1250 }), expected);
  assert.deepEqual(geminiUsage({ ...metadata, totalTokenCount: 1200 }), expected);
  assert.equal(geminiUsage(undefined), undefined);
});

test('only token counters and charges are written under the owner and model version', async () => {
  const writes = [];
  const docs = [];
  const ref = (path = []) => ({
    collection: key => ref([...path, key]),
    doc: key => ref([...path, key]),
    set: (fields, options) => writes.push({ path, fields, options }),
    get: () => ({ docs }),
  });
  const db = ref();
  const usage = { inputTokens: 1500, outputTokens: 700, reasoningTokens: 500, cachedTokens: 0, text: 'private' };
  const model = 'gpt-6.1-terra';
  const version = model + '-2026-12-01';
  assert.deepEqual(await recordUsage(db, 'owner', model, version, usage),
    { inputTokens: 1500, outputTokens: 700, costUsd: 0.005 });
  const totals = { calls: 1, inputTokens: 1500, outputTokens: 700, reasoningTokens: 500,
    cachedTokens: 0, unpriced: 0, costNanoUsd: 5000000 };
  assert.deepEqual(writes, [{
    path: ['_privateAiUsage', 'owner', 'models', version],
    fields: Object.fromEntries(Object.entries(totals).map(([key, n]) => [key, FieldValue.increment(n)])),
    options: { merge: true },
  }]);
  docs.push({ id: version, data: () => ({ ...totals, other: 'private' }) });
  assert.deepEqual(await readUsage(db, 'owner'), [{ model: version, calls: 1, inputTokens: 1500,
    outputTokens: 700, reasoningTokens: 500, cachedTokens: 0, unpriced: 0, costUsd: 0.005 }]);
  await recordUsage(db, 'owner', model, version, undefined);
  await recordUsage(db, 'owner', model, version, { inputTokens: 0, outputTokens: 0 });
  assert.equal(writes.length, 1);
  const result = await recordUsage(db, 'owner', 'gemini-5-flash', 'invalid/path', usage);
  assert.equal(result.costUsd, null);
  assert.equal(writes[1].path.at(-1), 'gemini-5-flash');
  assert.deepEqual(writes[1].fields.unpriced, FieldValue.increment(1));
});
