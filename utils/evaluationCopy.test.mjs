import assert from 'node:assert/strict';
import test from 'node:test';
import { applyScores, copyScores, planPaste } from './evaluationCopy.ts';

const roster = (...ids) => ids.map(id => ({id}));
const high = {level: 'high'};
const low = {level: 'low'};
const absent = {level: 'none', exceptionReason: 'longAbsence'};
const clear = {level: 'none'};

test('copy snapshots only results and complete exceptions for the current roster', () => {
    const source = {
        a: {...high, assessmentId: 'source', id: 'source_a', studentId: 'a'},
        b: {...absent, updatedAt: 123},
        c: clear,
        d: {level: 'none', exceptionReason: ''},
        former: high,
    };
    const entries = copyScores(roster('a', 'b', 'c', 'd', 'empty'), id => source[id]);
    source.a.level = 'low';
    assert.deepEqual([...entries], [['a', high], ['b', absent]]);
});

test('paste matches student IDs, preserves missing source rows and skips identical results', () => {
    const source = {a: high, b: absent, c: low, former: high};
    const entries = copyScores(roster('a', 'b', 'c', 'former'), id => source[id]);
    const saved = {a: high, b: {level: 'none', exceptionReason: 'transfer'}, d: low};
    const {insert, replace} = planPaste(roster('d', 'c', 'b', 'a'), entries, saved, {});
    assert.deepEqual(insert, [['c', low]]);
    assert.deepEqual(replace, [['b', absent]]);
    assert.deepEqual(applyScores(saved, {}, insert), {c: low});
    assert.deepEqual(applyScores(saved, {}, [...insert, ...replace]), {c: low, b: absent});
    assert.equal(saved.b.exceptionReason, 'transfer');
    assert.equal(saved.d, low);
});

test('treat unsaved edits as conflicts and remove edits that revert to saved values', () => {
    const students = roster('a', 'b', 'c', 'd');
    const saved = {a: high, b: low};
    const changes = {a: low, b: clear, c: {level: 'none', exceptionReason: ''}, d: absent};
    const entries = copyScores(roster('a', 'b', 'c'), () => high);
    const {insert, replace} = planPaste(students, entries, saved, changes);
    assert.deepEqual(insert, []);
    assert.equal(replace.length, 3);
    const next = applyScores(saved, changes, replace);
    assert.deepEqual(next, {b: high, c: high, d: absent});
    assert.equal(changes.a, low);
    assert.deepEqual(planPaste(students, entries, saved, next), {insert: [], replace: []});
});
