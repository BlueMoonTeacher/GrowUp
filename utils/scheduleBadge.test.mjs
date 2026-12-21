import assert from 'node:assert/strict';
import test from 'node:test';
import { findScheduleCategory, scheduleBadge, scheduleDisplayText } from './scheduleBadge.ts';

const family = { id: 'cat_1', label: '가족', badge: '🐯' };
const work = { id: 'cat_2', label: '업무' };
const categories = [family, work];

test('existing events can use either the category label or its ID', () => {
    for (const key of [family.label, family.id]) {
        const category = findScheduleCategory(categories, key);
        assert.equal(scheduleDisplayText(category, '나들이'), '🐯 나들이');
    }
    assert.equal(scheduleDisplayText(family, family.label), '🐯 가족');
    assert.equal(scheduleBadge(family, ''), '🐯');
});

test('the badge belongs to the configured category, independent of the title and account', () => {
    const title = '나들이';
    const otherAccount = [{ id: family.id, label: family.label }];
    assert.equal(scheduleDisplayText(family, title), '🐯 나들이');
    assert.equal(scheduleDisplayText(work, title), title);
    assert.equal(scheduleDisplayText(findScheduleCategory(otherAccount, family.label), title), title);
    assert.equal(scheduleDisplayText(undefined, title), title);
});

test('a manually prefixed title does not display the same badge twice', () => {
    for (const text of ['🐯 나들이', '  🐯나들이']) {
        assert.equal(scheduleBadge(family, text), '');
        assert.equal(scheduleDisplayText(family, text), text);
    }
});
