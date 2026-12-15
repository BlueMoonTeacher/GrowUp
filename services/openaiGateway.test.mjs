import test from 'node:test';
import assert from 'node:assert/strict';
import { generateOpenAI, classifyOpenAIError } from './openaiGateway.mjs';

const model = 'gpt-6.1-terra';
const key = 'fake-private-key';
const contents = { parts: [{ text: 'private prompt' }] };
const usage = {
  input_tokens: 100, output_tokens: 75,
  input_tokens_details: { cached_tokens: 40 },
  output_tokens_details: { reasoning_tokens: 30 },
};
const expectedUsage = { inputTokens: 100, outputTokens: 75, cachedTokens: 40, reasoningTokens: 30 };
const answer = text => ({
  model: model + '-2026-12-01', status: 'completed', usage,
  output: [
    { type: 'reasoning', content: [{ type: 'output_text', text: 'private reasoning' }] },
    { type: 'message', phase: 'commentary', content: [{ type: 'output_text', text: 'private commentary' }] },
    { type: 'message', phase: 'final_answer', content: [{ type: 'output_text', text }] },
  ],
});
const request = (overrides = {}) => generateOpenAI(key, { model, contents, ...overrides });
const bodyOf = mock => JSON.parse(mock.mock.calls.at(-1).arguments[1].body);

function safeError(status, code, metered = false) {
  return error => {
    const [actualStatus, actualCode, message] = classifyOpenAIError(error);
    assert.equal(actualStatus, status);
    assert.equal(actualCode, code);
    assert.equal(error.message, message);
    assert.match(message, /[가-힣]/);
    assert.doesNotMatch(error.stack + JSON.stringify(error), /private/);
    if (metered) assert.deepEqual(error.usage, expectedUsage);
    return true;
  };
}

test('connection checks use the selected model and only send application inputs', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({ ...answer(' OK '), model: undefined }));
  for (const id of ['gpt-6.1-terra', 'gpt-6.2-sol', 'gpt-6.3-astra', 'gpt-6-luna']) {
    assert.deepEqual(await request({ model: id, config: { url: 'https://example.invalid', tools: [{}], store: true } }),
      { text: 'OK', usage: expectedUsage, modelVersion: id });
    const [url, options] = mock.mock.calls.at(-1).arguments;
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, 'Bearer ' + key);
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal instanceof AbortSignal);
    assert.deepEqual(bodyOf(mock), {
      model: id, store: false, prompt_cache_options: { mode: 'explicit' }, reasoning: { effort: 'low' },
      input: [{ role: 'user', content: [{ type: 'input_text', text: 'private prompt' }] }],
    });
  }
});

test('strict object output and token accounting preserve the application contract', async t => {
  const text = '{"comment":"모둠 활동에 참여함."}';
  const result = answer(text);
  result.usage = { ...usage, input_tokens_details: { cached_tokens: 40, cache_write_tokens: 10 } };
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json(result));
  const responseSchema = { type: 'OBJECT', properties: { comment: { type: 'STRING', description: '교과평어' } } };
  const response = await request({ config: { responseMimeType: 'application/json', responseSchema } });
  assert.deepEqual(response, { text, modelVersion: result.model, usage: { ...expectedUsage, cacheWriteTokens: 10 } });
  assert.deepEqual(bodyOf(mock).text.format, {
    type: 'json_schema', name: 'growup_result', strict: true,
    schema: {
      type: 'object', properties: { comment: { type: 'string', description: '교과평어' } },
      required: ['comment'], additionalProperties: false,
    },
  });
});

test('PDF and image parts are inline only, root arrays are wrapped for the API and unwrapped for callers', async t => {
  const items = [{ num: 1, marks: [true] }];
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json(answer(JSON.stringify({ items }))));
  const images = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  const files = ['application/pdf', ...images].map(mimeType => ({ inlineData: { mimeType, data: 'YQ==' } }));
  const responseSchema = {
    type: 'ARRAY', items: { type: 'OBJECT', properties: {
      num: { type: 'NUMBER' }, marks: { type: 'ARRAY', items: { type: 'BOOLEAN' } },
    } },
  };
  const response = await request({
    contents: { parts: [...files, ...contents.parts] },
    config: { responseSchema, responseMimeType: 'application/json', maxOutputTokens: 32768, thinkingConfig: {} },
  });
  assert.deepEqual(JSON.parse(response.text), items);
  const body = bodyOf(mock);
  assert.equal(body.max_output_tokens, 32768);
  assert.deepEqual(body.input[0].content, [
    { type: 'input_file', filename: 'document.pdf', file_data: 'data:application/pdf;base64,YQ==' },
    ...images.map(mime => ({ type: 'input_image', image_url: 'data:' + mime + ';base64,YQ==' })),
    { type: 'input_text', text: 'private prompt' },
  ]);
  const root = body.text.format.schema;
  assert.deepEqual(root.required, ['items']);
  assert.equal(root.additionalProperties, false);
  assert.deepEqual(root.properties.items.items, {
    type: 'object', additionalProperties: false, required: ['num', 'marks'],
    properties: { num: { type: 'number' }, marks: { type: 'array', items: { type: 'boolean' } } },
  });
});

test('rejects malformed input, unsupported models, remote URLs and invalid attachments before fetch', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json(answer('OK')));
  await assert.rejects(generateOpenAI('', { model, contents }), safeError(403, 'openai-key-rejected'));
  for (const input of [
    { model: 'private-invalid-model' }, { contents: { parts: [] } }, { contents: { parts: [{ text: ' ' }] } },
    { contents: { parts: [{ fileData: { fileUri: 'https://example.invalid/private' } }] } },
    { config: { maxOutputTokens: -5 } }, { config: { responseMimeType: 'application/json' } },
    { config: { responseSchema: { type: 'ARRAY', items: { type: 'private' } } } },
    { config: { responseSchema: { type: 'STRING' } } },
  ]) await assert.rejects(request(input), safeError(400, 'openai-invalid-request'));
  for (const inlineData of [
    { mimeType: 'image/heic', data: 'YQ==' },
    { mimeType: 'image/png', data: 'https://example.invalid/private' },
    { mimeType: 'application/pdf', data: '!' },
  ]) await assert.rejects(request({ contents: { parts: [{ inlineData }] } }), safeError(400, 'openai-invalid-file'));
  assert.equal(mock.mock.callCount(), 0);
});

test('provider HTTP and transport errors are sanitized and never retried', async t => {
  const cases = [
    [400, 400, 'openai-invalid-request'], [401, 403, 'openai-key-rejected'], [403, 403, 'openai-key-rejected'],
    [404, 404, 'openai-model-unavailable'], [429, 429, 'openai-quota-exhausted', 'insufficient_quota'],
    [429, 429, 'openai-rate-limit'], [503, 502, 'openai-request-failed'],
  ];
  const mock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('private connection details'); });
  for (const [status, code, kind, upstreamCode] of cases) {
    mock.mock.mockImplementationOnce(async () => Response.json({
      error: { code: upstreamCode, message: 'private key and prompt' },
    }, { status }));
    await assert.rejects(request(), safeError(code, kind));
  }
  mock.mock.mockImplementationOnce(async () => { throw new DOMException('private details', 'TimeoutError'); });
  await assert.rejects(request(), safeError(504, 'openai-timeout'));
  await assert.rejects(request(), safeError(502, 'openai-request-failed'));
  assert.equal(mock.mock.callCount(), cases.length + 2);
});

test('refusals, truncated responses and malformed output keep usage and discard private content', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json(answer('private malformed answer')));
  mock.mock.mockImplementationOnce(async () => Response.json({
    ...answer('private'), output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'private details' }] }],
  }));
  await assert.rejects(request(), safeError(422, 'openai-refusal', true));
  mock.mock.mockImplementationOnce(async () => Response.json({ ...answer('private'), status: 'incomplete' }));
  await assert.rejects(request(), safeError(422, 'openai-incomplete', true));
  await assert.rejects(request({ config: { responseSchema: { type: 'ARRAY', items: { type: 'STRING' } } } }),
    safeError(502, 'openai-invalid-response', true));
});
