import assert from 'node:assert/strict';
import test from 'node:test';
import { formatWon } from '../constants/aiPricing.js';
import { levelCombinations, phraseKey } from '../utils/commentComposer.ts';
import {
    appendPhrases, groupSubjectDomains, planPhrases, planSubjects, selectedRequests, summarizeRequests,
} from './phraseBatch.ts';

const model = 'gpt-6.1-terra';
const domain = n => '영역' + n;
const group = n => Array.from({length: n}, (_, i) => ({
    id: n + '-' + i, subject: '국어', domain: domain(n),
    evaluationElement: '요소' + i, achievementStandard: '근거를 제시한다.',
    criteria: {high: '근거를 구체적으로 제시함.', middle: '근거를 제시함.', low: '도움을 받아 근거를 제시함.'},
}));
const domains = new Map([1,2,3,4].map(n => [domain(n), group(n)]));
const plan = (length = 'normal', has = () => false) => planPhrases(domains, model, length, has);

test('whole-subject plan covers all levels, splits large domains, and prices each actual request before rounding', () => {
    const requests = plan();
    assert.deepEqual(requests.map(t => [t.items.map(a => a.id).join(','), t.batchIndex]), [
        ['1-0', 0], ['2-0,2-1', 0], ['3-0,3-1,3-2', 0], ['3-0,3-1,3-2', 1], ['3-0,3-1,3-2', 2],
        ['4-0', 0], ['4-1', 0], ['4-2', 0], ['4-3', 0],
    ]);
    const total = summarizeRequests(requests);
    assert.equal(total.calls, 9);
    assert.equal(total.sentenceCount, 102);
    assert.equal(formatWon(total.cost), '122원');
    assert.equal(formatWon(summarizeRequests(plan('short')).cost), '100원');
    assert.equal(formatWon(summarizeRequests(plan('long')).cost), '150원');
    assert.equal(summarizeRequests(planPhrases(domains, 'unknown', 'normal', () => false)).cost, null);
    assert.deepEqual(summarizeRequests([]), {cost: 0, sentenceCount: 0, calls: 0});
});

test('skipping filled groups preserves every partial combination and updates the quote', () => {
    const filled = new Set(levelCombinations(1).map(levels => phraseKey(group(1), levels)));
    filled.add(phraseKey(group(2), ['high', 'middle']));
    const remaining = plan('normal', key => filled.has(key)).filter(job => !job.complete);
    assert.equal(remaining.filter(job => job.domain === domain(2)).length, 1);
    assert.equal(formatWon(summarizeRequests(remaining).cost), '112원');
    assert.equal(summarizeRequests(remaining).sentenceCount, 96);
});

test('excluded elements never generate a request, identical standalone plans are billed once', () => {
    const items = group(4);
    items.push({...items[0], id: 'other-semester', semester: '2'}, {...items[0], id: 'excluded', isExcluded: true});
    const requests = planPhrases(new Map([[domain(4), items]]), model, 'normal', () => false);
    assert.deepEqual(requests.map(job => job.items[0].id), ['4-0', '4-1', '4-2', '4-3']);
    assert.deepEqual(planPhrases(new Map([['없음', [items.at(-1)]]]), model, 'normal', () => false), []);
});

test('subject grouping preserves the first eligible order of subjects, domains and elements', () => {
    const item = (id, subject, domain, semester = '1', isExcluded = false) =>
        ({...group(1)[0], id, subject, domain, semester, isExcluded});
    const assessments = [
        item('a', '수학', '수', '2'), item('b', '체육', '운동', '1', true),
        item('c', '국어', ' 읽기 '), item('d', '음악', '  '),
        item('e', '국어', '쓰기'), item('f', '국어', '읽기'), item('g', '국어', '듣기', '2'),
        item('h', '국어', '읽기', '2', true), item('i', '음악', undefined, '2'),
    ];
    const first = groupSubjectDomains(assessments, '1', false);
    assert.deepEqual([...first.keys()], ['국어', '음악']);
    assert.deepEqual([...first.get('국어').keys()], ['읽기', '쓰기']);
    assert.deepEqual(first.get('국어').get('읽기').map(a => a.id), ['c', 'f']);
    assert.deepEqual([...groupSubjectDomains(assessments, '2', false).keys()], ['수학', '국어', '음악']);
    const both = groupSubjectDomains(assessments, '1', true);
    assert.deepEqual([...both.keys()], ['수학', '국어', '음악']);
    assert.deepEqual(both.get('음악').get('영역 없음').map(a => a.id), ['d', 'i']);
    const all = planSubjects(both, model, 'normal', () => false);
    assert.deepEqual(all.map(r => [r.subject, r.domain, r.items.map(a => a.id).join(',')]), [
        ['수학', '수', 'a'], ['국어', '읽기', 'c,f'], ['국어', '쓰기', 'e'],
        ['국어', '듣기', 'g'], ['음악', '영역 없음', 'd,i'],
    ]);
});

test('identical rubrics in different subjects have independent banks and totals round only once', () => {
    const items = ['국어', '수학', '사회'].map(subject => ({...group(1)[0], subject, semester: '2'}));
    const subjects = groupSubjectDomains(items, '2', false);
    const keys = items.map(item => phraseKey([item], ['high']));
    assert.equal(new Set(keys).size, 3);
    const requests = planSubjects(subjects, model, 'normal', (subject, key) => {
        assert.ok(levelCombinations(1).some(levels =>
            phraseKey([items.find(item => item.subject === subject)], levels) === key));
        return subject === '수학' || key === keys[0];
    });
    assert.deepEqual(requests.map(r => [r.subject, r.complete]), [['국어', false], ['수학', true], ['사회', false]]);
    const selected = new Set(['사회', '수학', '국어']);
    const all = selectedRequests(requests, selected, false);
    assert.deepEqual(all, requests);
    const total = summarizeRequests(all);
    assert.equal(total.calls, 3);
    assert.equal(total.sentenceCount, 18);
    assert.ok(Math.abs(total.cost - 0.021) < 1e-12);
    assert.deepEqual(all.map(r => formatWon(r.cost)), ['10원', '10원', '10원']);
    assert.equal(formatWon(total.cost), '29원');
    assert.deepEqual(selectedRequests(requests, selected, true), [requests[0], requests[2]]);
    assert.deepEqual(selectedRequests(requests, new Set(['수학']), true), []);
    assert.deepEqual(selectedRequests(requests, new Set(['수학']), false), [requests[1]]);
    assert.deepEqual(selectedRequests(requests, new Set(), false), []);
});

test('skipping completed domains retains all chunks of a partial domain in the same subject', () => {
    const items = [...group(1), ...group(3)].map(item => ({...item, semester: '1'}));
    const subjects = groupSubjectDomains(items, '1', false);
    const missing = phraseKey(group(3), ['low', 'low', 'low']);
    const requests = planSubjects(subjects, model, 'normal', (_, key) => key !== missing);
    const remaining = selectedRequests(requests, new Set(['국어']), true);
    assert.deepEqual(remaining.map(r => [r.domain, r.batchIndex]), [[domain(3), 0], [domain(3), 1], [domain(3), 2]]);
    assert.equal(summarizeRequests(remaining).sentenceCount, 54);
    assert.deepEqual(planSubjects(groupSubjectDomains(items, '2', false), model, 'normal', assert.fail), []);
});

test('append keeps saved and edited phrases, avoiding duplicates and unmodified drafts', () => {
    const items = group(1);
    const high = phraseKey(items, ['high']);
    const low = phraseKey(items, ['low']);
    const bank = {[high]: ['첫 문장임.'], [low]: ['원문임.']};
    const drafts = {[low]: '수정 중임.', other: '다른 영역임.'};
    const result = [
        {levels: ['high'], sentences: ['첫 문장임.', '추가 문장임.']},
        {levels: ['low'], sentences: ['수정 중임.', '두 번째임.']},
    ];
    const next = appendPhrases(drafts, bank, items, result);
    assert.deepEqual(next, {[high]: '첫 문장임.\n추가 문장임.', [low]: '수정 중임.\n두 번째임.', other: '다른 영역임.'});
    assert.deepEqual(appendPhrases(next, bank, items, result), next);
    assert.deepEqual(appendPhrases({}, bank, items, [{levels: ['high'], sentences: ['첫 문장임.']}]), {});
    assert.equal(drafts[low], '수정 중임.');
    assert.equal(bank[high].length, 1);
});
