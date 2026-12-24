import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BEHAVIOR_HELPER_AREAS,
  BEHAVIOR_HELPER_CATEGORIES,
  BEHAVIOR_HELPER_SCENES,
  BEHAVIOR_HELPER_TRAIT_GROUPS,
  BEHAVIOR_RECORD_EXAMPLES,
  categoriesForArea,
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

test('each area offers its own subcategories with a range of everyday observations', () => {
  assert.deepEqual(BEHAVIOR_HELPER_AREAS, ['학업', '예체능', '인성']);
  assert.deepEqual(BEHAVIOR_RECORD_EXAMPLES.slice(0, 3).map(item => item.area), BEHAVIOR_HELPER_AREAS);
  assert.equal(new Set(BEHAVIOR_HELPER_CATEGORIES).size, BEHAVIOR_HELPER_CATEGORIES.length);
  for (const area of BEHAVIOR_HELPER_AREAS) {
    const categories = categoriesForArea(area);
    const matches = findBehaviorExamples({ area });
    assert.ok(categories.length >= 5);
    assert.deepEqual(new Set(matches.map(({ example }) => example.category)), new Set(categories));
    assert.ok(matches.every(({ example }) => example.area === area));
    for (const category of categories) {
      for (const type of ['positive', 'neutral', 'guidance']) {
        assert.ok(findBehaviorExamples({ area, category, type }).length >= 3, [area, category, type].join(' '));
      }
    }
  }
  assert.deepEqual(findBehaviorExamples({ area: '학업', category: '음악' }), []);
  assert.ok(findBehaviorExamples({ area: '인성', category: '교우 관계', query: '친구' }).length > 1);
  assert.ok(findBehaviorExamples({ area: '예체능', query: '체육 협력' }).length > 1);
});

test('the default situations are broad and shared across examples', () => {
  const situations = new Map();
  for (const { example } of findBehaviorExamples({})) {
    const { scene, context } = example;
    if (situations.has(scene)) assert.equal(context, situations.get(scene));
    situations.set(scene, context);
    assert.doesNotMatch(context, /전시회|축제|현장체험학습|학급회의|국어|수학|\d/);
  }
});

test('area, category, scene, trait, observation type and search terms narrow the same list', () => {
  const filters = { area: '학업', category: '발표와 토의', scene: '발표와 토의', traitGroup: '감정', type: 'neutral' };
  const matches = findBehaviorExamples({ ...filters, query: '  발표   긴장 ' });
  assert.deepEqual(matches.map(({ example }) => example.title), ['발표할 때의 긴장']);
  assert.deepEqual(findBehaviorExamples({ ...filters, type: 'positive', query: '발표 긴장' }), []);
  assert.ok(findBehaviorExamples({ query: 'ai활용' }).some(({ example }) => example.title === '정보의 신뢰성 판단'));
  assert.ok(findBehaviorExamples({ query: '감정조절' }).length > 1);
});

test('search applies one matching situation without duplicating the observation or changing the original', () => {
  const original = BEHAVIOR_RECORD_EXAMPLES.find(example => example.title === '설명 경청');
  const matches = findBehaviorExamples({ query: '수학 경청' }).filter(({ example }) => example.id === original.id);
  assert.equal(matches.length, 1);
  assert.deepEqual(matches[0].example, { ...original, context: '수학 수업 중' });
  assert.equal(original.context, '수업 중');
  assert.equal(findBehaviorExamples({ query: '수학 국어' }).some(({ example }) => example.id === original.id), false);
});
