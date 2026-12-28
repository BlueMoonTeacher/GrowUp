import test from 'node:test';
import assert from 'node:assert/strict';
import { draftPhraseLibrary, phraseChunks } from './phraseLibrary.ts';
import { levelCombinations } from '../utils/commentComposer.ts';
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

test('the prompt varies predicates and endings without turning a supported ability into observed success', async () => {
  const plan = {...plans[0], criteria: {...plans[0].criteria, low: '도움을 받아 두 소수의 크기를 비교할 수 있음.'}};
  const rows = await draftPhraseLibrary([plan], 'normal', async (prompt, schema) => {
    assert.match(prompt, /first와 second를 한 문장씩/);
    assert.match(prompt, /어순만 바꾸지 말고.*핵심 서술어와 문장 구조/);
    assert.match(prompt, /도움 여부, 수행 범위, 정확도/);
    assert.match(prompt, /수행 가능성만.*실제로 해냈다고 단정하지/);
    assert.match(prompt, /‘할 수 있음\.’은 가능성을 표현해야 할 때만/);
    assert.match(prompt, /전체 예문에서 같은 끝맺음.*기준의 뜻을 유지/);
    assert.doesNotMatch(prompt, /private|studentName|evaluations/);
    const result = answer(schema.required);
    result.low = {
      first: '도움을 받아 두 소수의 크기를 비교할 수 있음.',
      second: '도움이 주어지면 두 소수의 대소 관계를 구별할 수 있음.',
    };
    return JSON.stringify(result);
  });
  assert.equal(rows.find(row => row.levels[0] === 'low').sentences.length, 2);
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

test('single chunks cover exactly the same combinations, prompts and drafts as a full request', async () => {
  for (const n of [1, 2, 3]) {
    const items = plans.slice(0, n);
    const chunks = phraseChunks(n);
    assert.deepEqual(chunks.map(chunk => chunk.length), n === 3 ? [9, 9, 9] : [3 ** n]);
    assert.deepEqual(chunks.flat(), levelCombinations(n));
    assert.equal(new Set(chunks.flat().map(row => row.join('_'))).size, 3 ** n);
    const requests = [];
    const whole = await draftPhraseLibrary(items, 'normal', async (prompt, schema) => {
      requests.push({prompt, schema});
      return JSON.stringify(answer(schema.required));
    });
    // Changing student results or identifiers must not affect even a single-chunk request.
    const changed = items.map(item => ({ ...item, studentName: 'private-new', level: 'high',
      evaluations: [{ studentId: 'private-123', level: 'low', comment: 'private-note' }] }));
    const separate = [];
    for (const [index, chunk] of chunks.entries()) {
      let calls = 0;
      const rows = await draftPhraseLibrary(changed, 'normal', async (prompt, schema) => {
        calls++;
        assert.deepEqual({prompt, schema}, requests[index]);
        assert.doesNotMatch(JSON.stringify({prompt, schema}), /private|studentName|evaluations/);
        assert.deepEqual(schema.required, chunk.map(levels => levels.join('_')));
        return JSON.stringify(answer(schema.required));
      }, index);
      assert.equal(calls, 1);
      assert.deepEqual(rows.map(row => row.levels), chunk);
      separate.push(...rows);
    }
    assert.deepEqual(separate, whole);
  }
});

test('invalid chunk indexes and plans cannot trigger a paid request', async () => {
  for (const count of [0, -1, 1.5, 4, NaN]) assert.deepEqual(phraseChunks(count), []);
  for (const n of [1, 2, 3]) {
    for (const index of [-1, 0.5, NaN, Infinity, null, '0', phraseChunks(n).length]) {
      await assert.rejects(draftPhraseLibrary(plans.slice(0, n), 'short', assert.fail, index), /묶음/);
    }
  }
  await assert.rejects(draftPhraseLibrary(plans, 'unexpected', assert.fail, 0), /길이/);
  await assert.rejects(draftPhraseLibrary([null], 'normal', assert.fail, 0), /평가 요소/);
  await assert.rejects(draftPhraseLibrary([{...plans[0], isExcluded: true}], 'normal', assert.fail, 0), /평가 요소/);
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
