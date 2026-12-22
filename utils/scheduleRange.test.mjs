import assert from 'node:assert/strict';
import test from 'node:test';
import {
    eventsOnDate, isScheduleDate, moveScheduleDates, scheduleDayLabel, scheduleNights,
    schedulePeriodLabel, scheduleRangeError, shiftScheduleDate,
} from './scheduleRange.ts';

const camp = {
    id: 'camp', date: '2026-12-31', endDate: '2027-01-02',
    time: '18:30', endTime: '09:00', isCompleted: false,
};

test('the same event belongs to every day of its range across weeks, months and years', () => {
    for (const day of ['2026-12-31', '2027-01-01', '2027-01-02']) {
        const matches = eventsOnDate([camp], day);
        assert.equal(matches.length, 1);
        assert.equal(matches[0], camp);
    }
    for (const day of ['2026-12-30', '2027-01-03']) assert.deepEqual(eventsOnDate([camp], day), []);
    assert.equal(scheduleNights(camp), 2);
    assert.equal(schedulePeriodLabel(camp), '2026-12-31 18:30 ~ 2027-01-02 09:00');
    assert.equal(schedulePeriodLabel(camp, false), '2026-12-31 ~ 2027-01-02');
});

test('single-day schedules with a missing, blank, or equal end date behave alike', () => {
    for (const endDate of [undefined, '', camp.date]) {
        const sameDay = { ...camp, endDate, time: '08:00' };
        assert.equal(scheduleRangeError(sameDay), '');
        assert.equal(scheduleDayLabel(sameDay, sameDay.date, true), '08:00–09:00');
        assert.equal(scheduleDayLabel(sameDay, sameDay.date, false), '');
        assert.equal(scheduleNights(sameDay), 0);
        assert.equal(eventsOnDate([sameDay], '2027-01-01').length, 0);
        assert.equal(moveScheduleDates(sameDay, '2027-03-01').endDate, '');
    }
});

test('overnight times belong to their respective dates and time visibility is respected', () => {
    assert.equal(scheduleRangeError(camp), '');
    assert.equal(scheduleDayLabel(camp, camp.date, true), '18:30');
    assert.equal(scheduleDayLabel(camp, '2027-01-01', true), '');
    assert.equal(scheduleDayLabel(camp, camp.endDate, true), '09:00');
    for (const day of [camp.date, '2027-01-01', camp.endDate]) {
        assert.equal(scheduleDayLabel(camp, day, false), '');
        assert.equal(scheduleDayLabel({ ...camp, time: '', endTime: '' }, day, true), '');
    }
    assert.equal(scheduleDayLabel({ ...camp, endTime: undefined }, camp.endDate, true), '');
    assert.equal(scheduleRangeError({ ...camp, time: '', endTime: '' }), '');
    assert.ok(scheduleRangeError({ ...camp, endDate: '' }));
    assert.ok(scheduleRangeError({ ...camp, endDate: '2026-12-30' }));
    assert.ok(scheduleRangeError({ ...camp, date: '' }));
    assert.ok(scheduleRangeError({ ...camp, endDate: '2027-02-29' }));
});

test('a copied span keeps its length across leap years and daylight saving changes', () => {
    assert.deepEqual(moveScheduleDates(camp, '2028-02-28'), { date: '2028-02-28', endDate: '2028-03-01' });
    assert.deepEqual(moveScheduleDates(camp, '2027-03-13'), { date: '2027-03-13', endDate: '2027-03-15' });
    assert.equal(shiftScheduleDate('2027-01-31', 1), '2027-02-01');
    assert.ok(isScheduleDate('2028-02-29'));
    for (const date of ['2027-02-29', '2027-2-01', '', '2027-04-31']) assert.equal(isScheduleDate(date), false);
});

test('continued events precede timed appointments, with completed events last', () => {
    const items = [
        { id: 'done', date: '2027-01-01', isCompleted: true },
        { id: 'noon', date: '2027-01-01', time: '12:00', isCompleted: false },
        { id: 'am', date: '2027-01-01', time: '10:00', isCompleted: false },
        camp,
    ];
    assert.deepEqual(eventsOnDate(items, '2027-01-01').map(e => e.id), ['camp', 'am', 'noon', 'done']);
    assert.equal(items[0].id, 'done');
});
