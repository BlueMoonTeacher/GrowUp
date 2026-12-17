import assert from 'node:assert/strict';
import test from 'node:test';
import { clause, composeDomains, levelCombinations, phraseKey, pickDomains } from './commentComposer.ts';

const plan = (id, domain, criteria = {}) => ({
    id, subject: '음악', domain, semester: '1', schoolYear: '2026',
    evaluationElement: id, achievementStandard: '음악의 특징을 이해한다.',
    criteria: { high: '리듬을 정확하게 표현한다.', middle: '리듬을 표현함.', low: '리듬을 일부 표현함.', ...criteria },
});
const evaluate = levels => Object.fromEntries(Object.entries(levels).map(([id, level]) => [id, { s: { level } }]));
const compose = (items, levels, bank = {}, length = 'normal', seed = 0) =>
    composeDomains(items, evaluate(levels), 's', bank, length, seed);
const a = plan('가락', '연주');
const b = plan('장단', '연주');
const c = plan('셈여림', '감상');
const d = plan('작곡', '창작');

test('enumerate every hypothetical grade vector with stable order and no ungraded rows', () => {
    for (const n of [1, 2, 3]) {
        const vectors = levelCombinations(n);
        assert.equal(new Set(vectors.map(row => row.join())).size, 3 ** n);
        assert.deepEqual(vectors[0], Array(n).fill('high'));
        assert.deepEqual(vectors.at(-1), Array(n).fill('low'));
    }
    for (const n of [0, -1, 2.1, 4]) assert.deepEqual(levelCombinations(n), []);
});

test('reuse by ordered plan content, including the exact standard, rubric and grade vector', () => {
    const key = (x, y = b) => phraseKey([x, y], ['high', 'low']);
    assert.match(key(a), /^[a-z0-9_]{1,32}$/);
    assert.equal(key(a), key({...a, id: 'other', semester: '2', schoolYear: '2027', evaluationElement: '  가락 '}));
    for (const field of ['subject', 'domain', 'evaluationElement', 'achievementStandard']) {
        assert.notEqual(key(a), key({...a, [field]: '새 내용'}));
    }
    assert.notEqual(key(a), key({...a, criteria: {...a.criteria, middle: '수정함.'}}));
    assert.notEqual(key(a), key(b, a));
    assert.notEqual(key(a), phraseKey([a, b], ['low', 'high']));
});

test('use the exact combined library row before any single-element sentences', () => {
    const bank = {
        [phraseKey([a, b], ['high', 'low'])]: ['가락을 정확히 연주하고 장단을 일부 표현함.'],
        [phraseKey([a, b], ['low', 'high'])]: ['다른 평가 조합을 나타냄.'],
        [phraseKey([a], ['high'])]: ['가락을 정확하게 연주할 수 있음.'],
    };
    const [choice] = compose([a, b], {가락: 'high', 장단: 'low'}, bank);
    assert.equal(choice.fallback, false);
    assert.deepEqual(choice.variants, ['가락을 정확히 연주하고 장단을 일부 표현함.']);
    assert.deepEqual(choice.evidence, [{item: a, level: 'high'}, {item: b, level: 'low'}]);
    const [mixed] = compose([a, b], {가락: 'high', 장단: 'middle'}, bank);
    assert.equal(mixed.fallback, true);
    assert.deepEqual(mixed.variants, ['가락을 정확하게 연주할 수 있으며 리듬을 표현함.']);
});

test('combine 4+ components locally into one bounded set of complete sentences', () => {
    const items = [a, b, plan('박자', '연주'), plan('운지', '연주')];
    const levels = {가락: 'high', 장단: 'high', 박자: 'high', 운지: 'high'};
    const bank = Object.fromEntries(items.map(item => [phraseKey([item], ['high']),
        ['표현함.', '이해함.', '설명함.', '파악함.'].map(end => item.id + '의 특징을 ' + end)]));
    const [choice] = compose(items, levels, bank);
    assert.equal(choice.fallback, false);
    assert.equal(choice.variants.length, 24);
    for (const text of choice.variants) {
        assert.equal(text.split('.').length, 2);
        assert.match(text, /^가락의 .+며 장단의 .+고 박자의 .+며 운지의 .+함\.$/);
    }
});

test('keep only assessed, included items for this student and never infer missing evidence', () => {
    const scores = {가락: {s: {level: 'high'}}, 장단: {other: {level: 'low'}},
        셈여림: {s: {level: 'none', exceptionReason: 'longAbsence'}}, 작곡: {s: {level: 'high'}}};
    const items = [a, b, c, {...d, isExcluded: true}, plan('즉흥', '창작')];
    const choices = composeDomains(items, scores, 's', {}, 'normal', 0);
    assert.equal(choices.length, 1);
    assert.deepEqual(choices[0].evidence, [{item: a, level: 'high'}]);
    assert.deepEqual(composeDomains(items, scores, 'other2', {}, 'normal', 0), []);
    assert.deepEqual(compose([a, plan('장단', '연주', {low: '노력 요함'})], {가락: 'high', 장단: 'low'}), []);
});

test('common domains precede average achievement, without repeated or unavailable domains', () => {
    const levels = {가락: 'high', 장단: 'middle', 셈여림: 'high', 작곡: 'low'};
    const choices = compose([a, b, c, d], levels);
    const names = rows => rows.map(row => row.domain);
    assert.deepEqual(names(choices), ['감상', '연주', '창작']);
    assert.deepEqual(names(pickDomains(choices, ['기타', '창작', '창작'], 2)), ['창작', '감상']);
    assert.deepEqual(names(pickDomains(choices.slice(0, 2), [], 3)), ['감상', '연주']);
    assert.deepEqual(names(pickDomains(choices.slice(0, 1), [], 2)), ['감상']);
    assert.deepEqual(pickDomains([], [], 2), []);
});

test('seed rotates ties and phrasings without weakening a stronger result', () => {
    const levels = {가락: 'high', 장단: 'high', 셈여림: 'high', 작곡: 'low'};
    const bank = {[phraseKey([a], ['high'])]: ['가락을 연주함.', '가락을 노래함.']};
    const first = compose([a, b, c, d], levels, bank);
    const next = compose([a, b, c, d], levels, bank, 'normal', 1);
    assert.deepEqual(first, compose([a, b, c, d], levels, bank));
    assert.equal(next.at(-1).domain, '창작');
    assert.notEqual(first[0].domain, next[0].domain);
    const phrase = rows => rows.find(row => row.domain === '연주').variants[0];
    assert.notEqual(phrase(first), phrase(next));
});

test('students sharing grades can receive independent wording in different domains', () => {
    const ids = Array.from({length: 30}, (_, i) => 'student' + i);
    const scores = Object.fromEntries(ids.map(id => [id, {level: 'high'}]));
    const bank = {
        [phraseKey([a], ['high'])]: ['가락을 연주함.', '가락을 노래함.'],
        [phraseKey([c], ['high'])]: ['셈여림을 설명함.', '셈여림을 파악함.'],
    };
    const comments = ids.map(id => {
        const choices = composeDomains([a, c], {가락: scores, 셈여림: scores}, id, bank, 'normal', 0);
        return pickDomains(choices, ['연주'], 2).map(choice => choice.variants[0]).join(' ');
    });
    assert.equal(new Set(comments).size, 4);
});

test('prioritize length presets without truncating or expanding teacher sentences', () => {
    const texts = [36, 58, 85].map(n => '가'.repeat(n) + '를 연주함.');
    const bank = {[phraseKey([a], ['high'])]: texts};
    for (const [index, length] of ['short', 'normal', 'long'].entries()) {
        const [choice] = compose([a], {가락: 'high'}, bank, length);
        assert.equal(choice.variants[0], texts[index]);
        assert.deepEqual(new Set(choice.variants), new Set(texts));
    }
});

test('convert rubric endings to nominal clauses and reject bare levels and multiple sentences', () => {
    assert.equal(clause('가락의 흐름을 설명할 수 있다.'), '가락의 흐름을 설명할 수 있음');
    assert.equal(clause('문제를 해결할 수 있음.'), '문제를 해결할 수 있음');
    assert.equal(clause('장단을 이해한다.'), '장단을 이해함');
    assert.equal(clause('0.5의 의미를 설명함.'), '0.5의 의미를 설명함');
    assert.equal(clause('악보를 읽는다.'), '악보를 읽음');
    assert.equal(clause('다양한 음악을 듣는다.'), '다양한 음악을 들음');
    assert.equal(clause('음악 표현에 어려움을 보입니다.'), '음악 표현에 어려움을 보임');
    assert.equal(clause('노랫말을 만든다.'), '노랫말을 만듦');
    for (const entry of ['', '잘함', '보통', '노력요함', '미실시', '평가함. 발표함.', '수준을 고르세요?']) {
        assert.equal(clause(entry), '');
    }
});
