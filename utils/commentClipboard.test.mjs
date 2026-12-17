import assert from 'node:assert/strict';
import test from 'node:test';
import { commentColumn } from './commentClipboard.ts';

const roster = ['10', '1', '02', '5'].map(number => ({
    id: 'id-' + number, number, name: {hangul: '학생' + number}
}));

test('copies only the enrolled students’ comments in numeric order without inventing rows for skipped numbers', () => {
    const comments = {'id-1': '가', 'id-02': '나', 'id-5': '다', 'id-10': '라', 'id-3': '전출'};
    assert.equal(commentColumn(roster, comments), '가\n나\n다\n라');
    assert.deepEqual(roster.map(s => s.number), ['10', '1', '02', '5']);
});

test('unwritten first, middle and last students keep their places', () => {
    assert.equal(commentColumn(roster, {'id-02': '문장', 'id-5': ' \t '}), '\n문장\n\n');
    assert.equal(commentColumn(roster, {}), '\n\n\n');
    assert.equal(commentColumn([], {}), '');
});

test('pasted paragraphs, tabs and line separators never create another cell or modify the original', () => {
    const original = '  글을  읽음. \r\n \n 요점을\t 정리함.\u2028생각을\u2029밝힘.\r끝. ';
    const comments = {'id-1': original};
    assert.equal(commentColumn(roster, comments), '글을  읽음. 요점을 정리함. 생각을 밝힘. 끝.\n\n\n');
    assert.equal(comments['id-1'], original);
});
