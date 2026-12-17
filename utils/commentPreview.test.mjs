import assert from 'node:assert/strict';
import test from 'node:test';
import { phraseKey } from './commentComposer.ts';
import { activeCommon, asLine, emptyPreview, makeCandidates, previewRows, toggle } from './commentPreview.ts';

const students = ['a', 'b', 'c', 'd'].map(id => ({id}));
const play = {id: 'p', subject: '음악', domain: '연주', criteria: {high: '가락을 연주함.'}};
const listen = {id: 'l', subject: '음악', domain: '감상', criteria: {low: '빠르기를 일부 구분함.'}};
const create = {id: 'c', subject: '음악', domain: '창작', criteria: {middle: '가락을 만듦.'}};
const items = [play, listen, create];
const evaluations = {
    p: {a: {level: 'high'}, b: {level: 'high'}, c: {level: 'high'}},
    l: {a: {level: 'low'}, b: {level: 'none'}},
    c: {a: {level: 'middle'}, b: {level: 'middle'}},
};
const candidates = makeCandidates(items, students, evaluations, {}, 'normal', 0);

test('subject-specific choices, omitted items and edits are independent for the same student', () => {
    const music = new Map([['연주', [play]], ['감상', [listen]], ['창작', [create]]]);
    const artItem = {id: 'art', subject: '미술', domain: '감상', criteria: {high: '작품을 설명함.'}};
    const art = new Map([['감상', [artItem]]]);
    const prefs = {count: 2, length: 'normal', combined: false, common: ['감상', '연주'], omitted: ['l']};
    const artPrefs = {...prefs, count: 1, common: toggle(prefs.common, '연주'), omitted: toggle(prefs.omitted, 'l')};
    assert.deepEqual(activeCommon(music, prefs), ['연주']);
    assert.deepEqual(activeCommon(art, artPrefs), ['감상']);
    assert.deepEqual(activeCommon(art, prefs), ['감상']);
    assert.deepEqual(toggle(artPrefs.common, '연주'), prefs.common);
    const musicState = emptyPreview();
    const artState = emptyPreview();
    musicState.edits.a = [{domain: '연주', text: '리듬을 살려 연주함.'}, {domain: '창작', text: '장단을 만듦.'}];
    musicState.checked.a = false;
    const [first] = previewRows(candidates, activeCommon(music, prefs), prefs.count, musicState);
    assert.equal(first.selected, false);
    assert.equal(first.comment, '리듬을 살려 연주함. 장단을 만듦.');
    const artCandidates = makeCandidates([artItem], students, {art: {a: {level: 'high'}}}, {}, artPrefs.length, 0);
    const [second] = previewRows(artCandidates, activeCommon(art, artPrefs), artPrefs.count, artState);
    assert.equal(second.comment, '작품을 설명함.');
    assert.equal(second.selected, true);
    assert.deepEqual(artState, {seed: 0, edits: {}, checked: {}});
});

test('a missing common domain requires review even if other domains fill the requested count', () => {
    const state = emptyPreview();
    const [a, b, c, d] = previewRows(candidates, ['감상'], 2, state);
    assert.equal(a.comment, '빠르기를 일부 구분함. 가락을 연주함.');
    assert.equal(a.selected, true);
    assert.deepEqual(b.missing, ['감상']);
    assert.equal(b.short, false);
    assert.equal(b.review, true);
    assert.equal(b.selected, false);
    assert.equal(c.short, true);
    assert.equal(d.ready, false);
    state.checked = {a: false, b: true, c: true, d: true};
    assert.deepEqual(previewRows(candidates, ['감상'], 2, state).map(row => row.selected), [false, true, true, false]);
});

test('two usable domains suffice for three requested sentences, one requires review, zero cannot be saved', () => {
    const rows = previewRows(candidates, [], 3, emptyPreview());
    assert.deepEqual(rows.map(r => [r.student.id, r.lines.length, r.review, r.selected]), [
        ['a', 3, false, true], ['b', 2, false, true], ['c', 1, true, false], ['d', 0, false, false],
    ]);
});

test('manual lines take priority, blank edits cannot be selected and restoring edits leaves candidates intact', () => {
    const state = emptyPreview();
    const original = previewRows(candidates, [], 2, state);
    state.edits.a = [asLine(candidates[0].choices[2]), {domain: '연주', text: '   '}];
    state.checked.a = true;
    const [blank] = previewRows(candidates, [], 2, state);
    assert.equal(blank.ready, false);
    assert.equal(blank.selected, false);
    state.edits.a[1].text = '  연주를 이어감.  ';
    assert.equal(previewRows(candidates, [], 2, state)[0].comment, '빠르기를 일부 구분함. 연주를 이어감.');
    delete state.edits.a;
    assert.deepEqual(previewRows(candidates, [], 2, state), original);
});

test('reroll is deterministic and uses the other expression without changing the selected domain', () => {
    const variants = ['가락을 연주함.', '악보에 맞추어 연주함.'];
    const bank = {[phraseKey([play], ['high'])]: variants};
    const preview = seed => {
        const rows = makeCandidates(items, students, evaluations, bank, 'normal', seed);
        return previewRows(rows, ['연주'], 1, {...emptyPreview(), seed})[0];
    };
    assert.deepEqual(new Set([preview(0).comment, preview(1).comment]), new Set(variants));
    assert.deepEqual(preview(0), preview(2));
});
