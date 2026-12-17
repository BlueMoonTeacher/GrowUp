import assert from 'node:assert/strict';
import test from 'node:test';
import { formatWon } from '../constants/aiPricing.js';
import { levelCombinations, phraseKey } from '../utils/commentComposer.ts';
import { appendPhrases, planPhrases, summarizeRequests } from './phraseBatch.ts';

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
