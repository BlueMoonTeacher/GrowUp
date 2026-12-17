import test from 'node:test';
import assert from 'node:assert/strict';
import { draftPhraseLibrary } from './phraseLibrary.ts';
import { generateOpenAI } from './openaiGateway.mjs';

const plans = ['소수 비교하기', '소수 더하기', '소수 빼기'].map(evaluationElement => ({
  subject: '수학', domain: '수와 연산', evaluationElement, achievementStandard: '소수를 이해한다.',
  criteria: { high: '근거를 제시함', middle: '계산함', low: '도움을 받아 해결함', note: 'private-criteria' },
  id: 'private-id', studentName: 'private-name', evaluations: [{ studentId: 'private-record' }],
  schoolYear: 'private-year', semester: 'private-term', timing: 'private-time',
}));

function answer(keys) {
  return Object.fromEntries([...keys].reverse().map(code => [code, {
    first: code + ' 조건에서 0.5의 의미를 이해함.',
    second: code + ' 조건에서 소수의 의미를 설명함',
  }]));
}

test('only plan fields and hypothetical combinations reach the provider, independent of response order', async () => {
  for (const n of [1, 2, 3]) {
    let calls = 0;
    const rows = await draftPhraseLibrary(plans.slice(0, n), 'short', async (prompt, schema) => {
      calls++;
      assert.doesNotMatch(JSON.stringify({ prompt, schema }), /private/);
      assert.match(prompt, /35~50/);
      assert.match(prompt, /도움을 받아 해결함/);
      assert.deepEqual(Object.keys(schema.properties), schema.required);
      assert.ok(schema.required.length <= 9);
      return JSON.stringify(answer(schema.required));
    });
    assert.equal(calls, n === 3 ? 3 : 1);
    assert.equal(rows.length, 3 ** n);
    assert.equal(new Set(rows.map(row => row.levels.join('_'))).size, rows.length);
    for (const { levels, sentences } of rows) {
      assert.equal(levels.length, n);
      assert.ok(levels.every(level => ['high', 'middle', 'low'].includes(level)));
      assert.equal(sentences.length, 2);
      assert.ok(sentences.every(sentence => sentence.startsWith(levels.join('_')) && sentence.endsWith('.')));
    }
  }
});

test('the OpenAI gateway accepts the keyed phrase schema and both variants', async t => {
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    const schema = JSON.parse(options.body).text.format.schema;
    assert.deepEqual(schema.properties.high_low.required, ['first', 'second']);
    return Response.json({ status: 'completed', output: [{ type: 'message', content: [
      { type: 'output_text', text: JSON.stringify(answer(schema.required)) },
    ] }] });
  });
  const rows = await draftPhraseLibrary(plans.slice(0, 2), 'long', async (text, responseSchema) => {
    const response = await generateOpenAI('fake-key', {
      model: 'gpt-6.1-terra', contents: { parts: [{ text }] }, config: { responseSchema },
    });
    return response.text;
  });
  assert.equal(rows.length, 9);
});

test('reject an invalid plan before the first request', async () => {
  for (const items of [[], [...plans, plans[0]], [{ ...plans[0], isExcluded: true }],
    [plans[0], { ...plans[1], domain: '다른 영역' }], [plans[0], { ...plans[1], subject: '다른 교과' }]]) {
    await assert.rejects(draftPhraseLibrary(items, 'normal', assert.fail), /평가 요소/);
  }
});

test('never retry or return partial drafts for malformed, missing, duplicated or multi-sentence output', async () => {
  for (const invalid of ['{"private"', '{}', { first: '', second: '비교할 수 있음.' },
    { first: '소수를 비교함.', second: '소수를 비교함' },
    { first: '소수를 비교함. 소수를 더함.', second: '소수를 더할 수 있음.' }]) {
    let calls = 0;
    await assert.rejects(draftPhraseLibrary(plans, 'normal', async (_, { required }) => {
      if (++calls === 1) return JSON.stringify(answer(required));
      if (typeof invalid === 'string') return invalid;
      return JSON.stringify({ ...answer(required), [required[0]]: invalid });
    }), error => error.message.startsWith('AI 응답') && !error.message.includes('private'));
    assert.equal(calls, 2);
  }
});
