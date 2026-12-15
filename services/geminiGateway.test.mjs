import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateGemini, listGeminiModels, generateWithModelFallback, classifyGeminiError, isValidGeminiKeyInput, getGeminiQuotaDetails } from './geminiGateway.mjs';
import { normalizeGeminiModel, geminiModelLabel, isGeminiModelId } from '../constants/geminiModels.js';

test('new profiles get Hydrogen and saved choices survive a settings round trip', () => {
  assert.equal(normalizeGeminiModel(), 'gemini-4-hydrogen');
  for (const id of ['gemini-4-carbon', 'gemini-4-neon', 'gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.7-flash']) {
    assert.equal(normalizeGeminiModel(id), id);
  }
  assert.match(geminiModelLabel('gemini-3.7-flash'), /3\.7 Flash → 3\.8 Flash/);
  assert.equal(normalizeGeminiModel('gemini-3.1-flash-lite'), 'gemini-3.5-flash-lite');
  for (const id of ['models/gemini-4-carbon', 'gemini-4-live', 'gemini-3.8-flash-tts', 'gemini-4-neon-image', 'constructor', null, {}]) {
    assert.equal(isGeminiModelId(id), false);
  }
});

test('catalog keeps only compatible generation IDs, deduplicates, and checks new versions against the same key', async () => {
  const newer = 'gemini-4.1-hydrogen';
  const ai = { models: {
    list: async function* () {
      for (const id of ['gemini-3.8-flash', 'gemini-4-carbon', 'gemini-4-carbon', 'gemini-3.7-flash',
        'gemini-4-live', 'gemini-3.8-flash-tts', 'gemini-4-neon', newer, 'other']) {
        yield { name: 'models/' + id, supportedActions: ['generateContent'], description: 'not for client' };
      }
      yield { name: 'models/gemini-4.1-carbon', supportedActions: ['countTokens'] };
    },
    generateContent: async request => ({ text: request.model }),
  } };
  assert.deepEqual(await listGeminiModels(ai), [newer, 'gemini-4-neon', 'gemini-4-carbon', 'gemini-3.8-flash']);
  assert.equal((await generateGemini(ai, { model: normalizeGeminiModel(newer) })).text, newer);
  await assert.rejects(generateGemini(ai, { model: 'gemini-4.1-carbon' }), { status: 404 });
});

test('a connection check never retries a different model, ordinary requests retain 404 fallback', async () => {
  const ai = { models: {
    list: async function* () {
      yield { name: 'models/gemini-3.8-flash', supportedActions: ['generateContent'] };
    },
    generateContent: async ({model}) => {
      if (model === 'gemini-4-carbon') throw { status: 404 };
      return { text: 'OK', modelVersion: model };
    },
  } };
  const request = { model: 'gemini-4-carbon', contents: { parts: [{ text: 'OK' }] } };
  await assert.rejects(generateGemini(ai, request, true), { status: 404 });
  assert.equal((await generateGemini(ai, request)).modelVersion, 'gemini-3.8-flash');
});

test('distinguishes zero allocation and retains only safe quota metadata', () => {
  const error = { status: 429, message: JSON.stringify({ error: { message: 'private content', details: [{
    '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaMetric: 'generativelanguage.googleapis.com/generate_content_free_tier_requests', quotaValue: '0', quotaDimensions: { private: 'do not log' } }]
  }] } }) };
  assert.deepEqual(getGeminiQuotaDetails(error), { metrics: ['generativelanguage.googleapis.com/generate_content_free_tier_requests'], zeroLimit: true });
  assert.equal(classifyGeminiError(error, 'generate')[1], 'gemini-quota-unavailable');
  assert.deepEqual(getGeminiQuotaDetails({ message: 'not JSON' }), { metrics: [], zeroLimit: false });
});

test('accepts new auth keys, legacy keys and longer opaque credentials', () => {
  for (const key of ['AQ.' + 'x'.repeat(50), 'AIza' + 'x'.repeat(35), 'AQ.' + 'x'.repeat(500)]) {
    assert.equal(isValidGeminiKeyInput(key), true);
  }
});

test('rejects empty, malformed and oversized key inputs', () => {
  for (const key of ['', 'AQ.short', null, 123, 'x'.repeat(2049), 'AQ.' + 'x'.repeat(30) + '\n', 'AQ.' + 'x'.repeat(30) + ' space', 'AQ.' + 'x'.repeat(30) + '\u0000']) {
    assert.equal(isValidGeminiKeyInput(key), false);
  }
});

test('missing model retries with an available approved model and preserves the image/schema', async () => {
  const calls = [];
  const request = { model: 'missing', contents: { parts: [{ inlineData: { data: 'test', mimeType: 'image/png' } }] }, config: { responseMimeType: 'application/json' } };
  const ai = { models: {
    generateContent: async input => { calls.push(input); if (input.model === 'missing') throw { status: 404 }; return { text: '[]' }; },
    list: async function* () { yield { name: 'models/unapproved', supportedActions: ['generateContent'] }; yield { name: 'models/available', supportedActions: ['generateContent'] }; },
  } };
  assert.deepEqual(await generateWithModelFallback(ai, request, new Set(['missing', 'available'])), { text: '[]' });
  assert.deepEqual(calls[1], { ...request, model: 'available' });
  assert.equal(calls.length, 2);
});

test('fallback drops model-specific thinking settings', async () => {
  const calls = [];
  const request = { model: 'missing', contents: {}, config: { responseMimeType: 'application/json', thinkingConfig: { thinkingLevel: 'low' } } };
  const ai = { models: {
    generateContent: async input => { calls.push(input); if (input.model === 'missing') throw { status: 404 }; return { text: '[]' }; },
    list: async function* () { yield { name: 'models/available', supportedActions: ['generateContent'] }; },
  } };
  await generateWithModelFallback(ai, request, new Set(['missing', 'available']));
  assert.deepEqual(calls[1], { model: 'available', contents: {}, config: { responseMimeType: 'application/json' } });
});

test('aborted or timed out Gemini calls report a timeout', () => {
  assert.equal(classifyGeminiError({ name: 'AbortError' }, 'generate')[1], 'gemini-timeout');
  assert.equal(classifyGeminiError({ status: 504 }, 'generate')[1], 'gemini-timeout');
});

for (const status of [400, 401, 403, 429, 503]) {
  test(`does not retry or list models for ${status}`, async () => {
    const error = { status };
    const ai = { models: { generateContent: async () => { throw error; }, list: () => assert.fail('unexpected model listing') } };
    await assert.rejects(generateWithModelFallback(ai, {}, new Set()), e => e === error);
  });
}

test('credential service failures are not reported as invalid user API keys', () => {
  assert.equal(classifyGeminiError({ code: 7 }, 'credentials')[1], 'key-read-failed');
  assert.equal(classifyGeminiError({ status: 404 }, 'generate')[1], 'gemini-model-unavailable');
  assert.equal(classifyGeminiError({ status: 429 }, 'generate')[1], 'gemini-quota-exceeded');
});
