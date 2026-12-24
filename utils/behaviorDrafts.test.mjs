import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareBehaviorRecords } from './behaviorDrafts.ts';

const draft = {
  date: '2026-12-23', period: '일반', observationType: 'positive',
  content: '  친구를 열심히 도와줌.  ', context: '', followUp: '',
  id: 'example', title: '추천 예문', note: '비공개 메모', reason: '친구 돕기',
};

test('register only reviewed record fields with individual dates, periods and manual types', () => {
  const second = { ...draft, date: '2027-01-03', period: '3교시', observationType: 'neutral',
    content: '발표를 준비함.', context: ' 수업 중 ', followUp: ' 짧게 말해 보도록 격려함. ' };
  const { records, error } = prepareBehaviorRecords([draft, second], []);
  assert.equal(error, '');
  assert.equal(records.length, 2);
  assert.deepEqual(records[0], {
    date: draft.date, period: draft.period, content: draft.content.trim(), observationType: 'positive',
    context: '', followUp: '', observationTypeSource: 'manual', timestamp: records[0].timestamp,
  });
  assert.ok(Number.isFinite(records[0].timestamp));
  assert.equal(records[1].date, second.date);
  assert.equal(records[1].period, second.period);
  assert.equal(records[1].observationType, 'neutral');
  assert.equal(records[1].context, second.context.trim());
  assert.equal(records[1].followUp, second.followUp.trim());
});

test('no part of a batch is saved if dates or text are invalid or the same observation is repeated', () => {
  for (const delta of [{date: ''}, {date: '2027-02-29'}, {content:'   '}, {content: '친구를  열심히 도와줌.'}]) {
    const result = prepareBehaviorRecords([draft, { ...draft, ...delta }], []);
    assert.match(result.error, /2번째/);
    assert.deepEqual(result.records, []);
  }
  assert.match(prepareBehaviorRecords([draft], [draft]).error, /동일한/);
  assert.ok(prepareBehaviorRecords([], []).error);
  assert.equal(prepareBehaviorRecords([{ ...draft, period: '4교시' }], [draft]).error, '');
  assert.equal(prepareBehaviorRecords([{ ...draft, date: '2028-02-29' }], [draft]).error, '');
});
