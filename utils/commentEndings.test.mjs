import test from 'node:test';
import assert from 'node:assert/strict';
import { endingFamily, expressionVariants, polishComments } from './commentEndings.ts';
import { alternateLine, emptyPreview, makeCandidates, previewRows } from './commentPreview.ts';
import { phraseKey } from './commentComposer.ts';

const source = [
    '면담 절차를 이해하고 상대를 고려하여 면담할 수 있음.',
    '상황에 어울리는 관용 표현을 활용할 수 있음.',
    '매체 이용 습관을 돌아보고 바람직한 이용 방법을 탐색할 수 있음.',
    '독자에 맞는 내용으로 글을 쓸 수 있음.',
];
const items = source.map((high, i) => ({
    id: 'q' + i, subject: '국어', domain: ['듣기', '문법', '매체', '쓰기'][i],
    evaluationElement: '요소' + i, criteria: {high, low: '도움을 받아 단서를 찾을 수 있음.'},
}));
const students = Array.from({length: 24}, (_, i) => ({id: 'student' + i}));
const levels = Object.fromEntries(students.map(s => [s.id, {level: 'high'}]));
const evaluations = Object.fromEntries(items.map(item => [item.id, levels]));
// Exercise the ordinary composer even when the teacher is offered an observation instead.
const ordinary = {observations: Object.fromEntries(students.map(({id}) => [id, {enabled: false, text: ''}]))};
const draft = (seed = 0, common = [], count = 2, bank = {}, scores = evaluations, changes = {}) =>
    previewRows(makeCandidates(items, students, scores, bank, 'normal', seed), common, count,
        {...emptyPreview(), seed, ...changes});

test('vary ability descriptions without claiming observed success, keeping known Korean conjugations', () => {
    for (const [form, active] of [['면담할','면담하는'], ['읽을','읽는'], ['쓸','쓰는'], ['만들','만드는'],
        ['풀','푸는'], ['들을','듣는'], ['지을','짓는'], ['나타낼','나타내는']]) {
        const sentence = '순서에 맞게 ' + form + ' 수 있음.';
        assert.deepEqual(expressionVariants(sentence), [
            sentence, '순서에 맞게 ' + active + ' 능력을 갖춤.', '순서에 맞게 ' + form + ' 줄 앎.',
        ]);
    }
    assert.equal(endingFamily('알맞은 내용을 쓸 수 있음.'), endingFamily('지도에 따라 해결할 수 있음.'));
    assert.equal(expressionVariants('지도를 보고 경로를 설명할 수 있음.').length, 3);
    assert.deepEqual(expressionVariants('도움을 받아 낱말을 읽을 수 있음.'), ['도움을 받아 낱말을 읽을 수 있음.']);
    for (const text of ['관심이 필요함.', '계속 연습하면 해결할 수 있음.', '가능할 수 있음.',
        '쉽지 않을 수 있음.', '생각을 표현하지 못함.', '글을 쓸 수 없음.', '노력이 필요할 수 있음.']) {
        assert.deepEqual(expressionVariants(text), [text]);
    }
});

const qualified = [
    '안내된 절차에 따라 실험을 수행할 수 있음.',
    '교사의 도움을 받아 낱말을 읽을 수 있음.',
    '친구의 도움으로 짧은 글을 쓸 수 있음.',
    '시범을 보고 악기를 연주할 수 있음.',
    '교사와 함께 식을 세울 수 있음.',
    '순서 카드를 보며 활동을 수행할 수 있음.',
    '글의 내용을 일부 설명할 수 있음.',
    '제한적으로 의견을 표현할 수 있음.',
    '교사의 지도에 따라 문제를 해결할 수 있음.',
    '표현 방법을 부분적으로 활용할 줄 앎.',
    '주어진 힌트를 참고해 자료를 분류함.',
    '안내에 따라 활동을 수행하는 모습을 보임.',
    '친구와 생각을 나누어 봄.',
    '소리 내어 읽는 낱말을 따라 짚음.',
];

test('keep support conditions and teacher observations intact when polishing repeated endings', () => {
    for (const text of qualified) assert.deepEqual(expressionVariants(text), [text]);
    const unchanged = qualified.join(' ');
    const result = polishComments([
        {id: 'protected', text: unchanged},
        {id: 'mixed', text: qualified[0] + ' ' + source[1]},
    ]);
    assert.equal(result.has('protected'), false);
    assert.ok(expressionVariants(source[1]).slice(1).some(text => result.get('mixed') === qualified[0] + ' ' + text));
});

test('ordinary composition and rerolls offer only the original qualified text, including library observations', () => {
    const low = Object.fromEntries(students.map(s => [s.id, {level: 'low'}]));
    const scores = Object.fromEntries(items.map(item => [item.id, low]));
    const domains = items.map(item => item.domain);
    const texts = [qualified[0], qualified[3], ...qualified.slice(-2)];
    const bank = Object.fromEntries(items.map((item, i) => [phraseKey([item], ['low']), [texts[i]]]));
    for (const seed of [0, 1, 2]) {
        for (const row of draft(seed, domains, domains.length, bank, scores, ordinary)) {
            assert.equal(row.comment, texts.join(' '));
            for (const choice of row.choices) assert.deepEqual(choice.variants, [texts[domains.indexOf(choice.domain)]]);
        }
    }
});

test('equally rated domains produce varied pairs, non-repeated endings, and stable manual choices', () => {
    const rows = draft();
    const pairs = rows.map(r => r.lines.map(l => l.domain).sort().join());
    assert.equal(new Set(pairs).size, 6);
    assert.ok(new Set(rows.map(r => r.comment)).size >= 20);
    assert.deepEqual(rows, draft());
    assert.notDeepEqual(rows.map(r => r.comment), draft(1).map(r => r.comment));
    for (const r of [...rows, ...draft(1)]) {
        assert.notEqual(endingFamily(r.lines[0].text), endingFamily(r.lines[1].text));
        for (const l of r.lines) {
            assert.ok(r.choices.find(c => c.domain === l.domain).variants.includes(l.text));
        }
    }
    const manual = [{domain:'듣기', text:'직접 쓴 첫 문장임.'}, {domain:'쓰기', text:'교사가 추가한 내용임.'}];
    const after = draft(0, [], 2, {}, evaluations, {edits: {student0: manual}, checked:{student0:false}});
    assert.deepEqual(after[0].lines, manual);
    assert.equal(after[0].selected, false);
    assert.deepEqual(after.slice(1), rows.slice(1));
});

test('keep common domains in order and never trade achievement for a different ending', () => {
    const low = Object.fromEntries(students.map(s => [s.id, {level:'low'}]));
    const scores = {...evaluations, q1:low, q2:low};
    for (const row of draft(0, ['매체'], 3, {}, scores, ordinary)) {
        assert.equal(row.lines[0].domain, '매체');
        assert.equal(row.lines[0].text, '도움을 받아 단서를 찾을 수 있음.');
        assert.deepEqual(row.lines.slice(1).map(l=>l.domain).sort(), ['듣기','쓰기']);
    }
    const fixed = ['매체','쓰기'];
    const original = draft(0, fixed);
    const rerolled = draft(1, fixed);
    assert.notEqual(original[0].comment, rerolled[0].comment);
    assert.deepEqual(rerolled[0].lines.map(l => l.domain), fixed);
    for (const row of draft(0, [], 4)) {
        const endings = row.lines.map(l => endingFamily(l.text));
        assert.equal(new Set(endings).size, 3);
        assert.ok(endings.every((ending, i) => !i || endings[i - 1] !== ending));
    }
});

test('prefer different original library expressions and keep manual alternatives reachable', () => {
    const bank = {
        [phraseKey([items[0]],['high'])]: [source[0]],
        [phraseKey([items[1]],['high'])]: [source[1], '문맥에 알맞은 관용 표현을 골라 씀.'],
    };
    const row = draft(0, ['듣기','문법'], 2, bank)[0];
    assert.equal(row.lines[0].text, source[0]);
    assert.equal(row.lines[1].text, bank[phraseKey([items[1]],['high'])][1]);
    const choice = row.choices.find(c=>c.domain==='문법');
    const lines = [...row.lines];
    const seen = new Set();
    for (let i=0; i<choice.variants.length; i++) {
        lines[1] = alternateLine(choice, lines, 1);
        seen.add(lines[1].text);
    }
    assert.deepEqual(seen, new Set(choice.variants));
});

test('saved comment suggestions affect only repeated endings, preserving decimals, spacing, order and original text', () => {
    const original = '  0.5의 뜻을 설명할 수 있음.\r\n  풀이 과정을 글로 쓸 수 있음.  ';
    const rows = [
        {id:'a', text:original}, {id:'b', text:original}, {id:'c',text:'면담 내용을 정리함. 각자의 의견을 발표함.'},
        {id:'d',text:'서로 다른 두 가지를 발표함. 기록을 읽음.'},
        {id:'e',text:'노력이 필요함. 안내가 더 필요함.'}, {id:'f',text:source[0]},
    ];
    const result = polishComments(rows);
    assert.deepEqual([...result.keys()], ['a','b','c']);
    assert.notEqual(result.get('a'),result.get('b'));
    assert.equal((result.get('a').match(/수 있음/g)||[]).length,1);
    assert.match(result.get('a'),/^  0\.5의 뜻을 설명.*\.\r\n  풀이 과정을 글로 .+\.  $/);
    assert.match(result.get('c'),/모습을 보임/);
    assert.equal(rows[0].text,original);
    assert.deepEqual(polishComments([{id:'a',text:result.get('a')}]),new Map());
});
