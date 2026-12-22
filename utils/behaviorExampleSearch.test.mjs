import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BEHAVIOR_HELPER_CATEGORIES,
  BEHAVIOR_HELPER_SCENES,
  BEHAVIOR_HELPER_TRAIT_GROUPS,
  BEHAVIOR_RECORD_EXAMPLES,
} from '../constants/behaviorRecordHelper.ts';
import { findBehaviorExamples } from './behaviorExampleSearch.ts';

test('each example offers a distinct observation and follow-up that can be applied together', () => {
  const examples = BEHAVIOR_RECORD_EXAMPLES;
  assert.ok(examples.length >= 300);
  for (const field of ['id', 'title', 'content', 'followUp']) {
    const values = examples.map(example => example[field].trim());
    assert.ok(values.every(Boolean), field);
    assert.equal(new Set(values).size, examples.length, field);
  }
  const results = findBehaviorExamples({});
  assert.equal(results.length, examples.length);
  for (const { example, traitGroups } of results) {
    assert.ok(example.context.trim() && example.traits.length && traitGroups.length, example.title);
    assert.ok(['positive', 'neutral', 'guidance'].includes(example.observationType));
    assert.ok(BEHAVIOR_HELPER_CATEGORIES.includes(example.category));
    assert.ok(BEHAVIOR_HELPER_SCENES.includes(example.scene));
  }
});

test('the first set covers all categories and every filter offers choices', () => {
  const first = BEHAVIOR_RECORD_EXAMPLES.slice(0, BEHAVIOR_HELPER_CATEGORIES.length);
  assert.deepEqual(new Set(first.map(example => example.category)), new Set(BEHAVIOR_HELPER_CATEGORIES));
  for (const category of BEHAVIOR_HELPER_CATEGORIES) {
    const matches = findBehaviorExamples({ category });
    assert.ok(matches.length > 1, category);
    assert.ok(matches.every(({ example }) => example.category === category));
  }
  for (const scene of BEHAVIOR_HELPER_SCENES) assert.ok(findBehaviorExamples({ scene }).length > 1, scene);
  for (const traitGroup of BEHAVIOR_HELPER_TRAIT_GROUPS) {
    assert.ok(findBehaviorExamples({ traitGroup }).length > 1, traitGroup);
  }
});

test('category, scene, trait, observation type and independent search terms narrow the same list', () => {
  const filters = { category: '디지털 생활', scene: '온라인', traitGroup: '정보 활용', type: 'guidance' };
  const matches = findBehaviorExamples({ ...filters, query: '  메시지   질문 ' });
  assert.deepEqual(matches.map(({ example }) => example.title), ['연달아 보낸 메시지 돌아보기']);
  assert.deepEqual(findBehaviorExamples({ ...filters, type: 'positive', query: '메시지 질문' }), []);
  assert.ok(findBehaviorExamples({ query: 'ai활용' }).some(({ example }) => example.title === '인공지능 답변 검토'));
  assert.ok(findBehaviorExamples({ query: '감정조절' }).length > 1);
});

test('search applies one matching situation without duplicating the observation or changing the original', () => {
  const original = BEHAVIOR_RECORD_EXAMPLES.find(example => example.id === 'behavior-helper-1');
  const matches = findBehaviorExamples({ query: '수학 경청' }).filter(({ example }) => example.id === original.id);
  assert.equal(matches.length, 1);
  assert.deepEqual(matches[0].example, { ...original, context: '수학 활동 중' });
  assert.equal(original.context, '국어 수업 중');
  assert.equal(findBehaviorExamples({ query: '수학 국어' }).some(({ example }) => example.id === original.id), false);
});
