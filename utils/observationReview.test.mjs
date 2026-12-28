import assert from 'node:assert/strict';
import test from 'node:test';
import { isObservationChange, observationReviewRows } from './observationReview.ts';

const items = ['a', 'b', 'c', 'd', 'e'].map(id => ({id}));
const evaluations = Object.fromEntries(items.map(({id}, i) => [id, {
    half: {level: ['low', 'middle', 'low', 'high', 'none'][i]},
    fewer: {level: ['low', 'low', 'middle', 'middle', 'high'][i]},
    one: {level: i === 0 ? 'low' : 'none'},
    all: {level: 'low'},
}]));

test('review follows roster order, keeps the original text and uses the same observation threshold', () => {
    const students = ['half', 'fewer', 'one', 'all'].map(id => ({id}));
    const comments = {all: '기존 평어', one: '한 건', fewer: '두 건', half: '  첫 문장.\n두 번째 문장.  '};
    const rows = observationReviewRows(students, comments, items, evaluations);
    assert.deepEqual(rows.map(r => r.student.id), ['half', 'all']);
    assert.equal(rows[0].student, students[0]);
    assert.equal(rows[0].original, comments.half);
    assert.deepEqual(rows.map(r => r.lowCount), [2, 5]);
    assert.deepEqual(rows[0].evidence.map(e => [e.item.id, e.level]), [
        ['a', 'low'], ['b', 'middle'], ['c', 'low'], ['d', 'high'],
    ]);
});

test('missing or blank comments and missing assessments are not review candidates', () => {
    const students = [{id: 'all'}, {id: 'half'}];
    for (const comments of [{}, {all: '', half: ' \n\t '}, {unlisted: '기존 평어'}]) {
        assert.deepEqual(observationReviewRows(students, comments, items, evaluations), []);
    }
    assert.deepEqual(observationReviewRows(students, {all: '평어'}, [], evaluations), []);
    assert.deepEqual(observationReviewRows(students, {all: '평어'}, items, {}), []);
});

test('only supplied unique and included assessments count', () => {
    const students = [{id: 'fewer'}];
    const comments = {fewer: '기존 평어'};
    const scope = [...items.slice(0, 4), items[0], {...items[4], isExcluded: true}, {id: 'missing'}];
    const [row] = observationReviewRows(students, comments, scope, evaluations);
    assert.equal(row.lowCount, 2);
    assert.deepEqual(row.evidence.map(e => e.item.id), ['a', 'b', 'c', 'd']);
    assert.deepEqual(observationReviewRows(students, comments, [items[0], items[0]], evaluations), []);
});

test('empty drafts and outer whitespace edits do not count, internal edits do', () => {
    const original = '  원을 그림.\n선을 그음. ';
    for (const draft of ['', '  \t', original, original.trim(), '\n원을 그림.\n선을 그음.\t']) {
        assert.equal(isObservationChange(original, draft), false);
    }
    assert.equal(isObservationChange(original, '원을 그림. 선을 그음.'), true);
    assert.equal(isObservationChange(original, '  원의 둘레를 손으로 짚음.  '), true);
});
