import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultHealthSettings as settings, weekStart, updateSettings } from './healthLog.ts';
import { followingDays, healthCopy, healthMetadata, sectionKeys, summarizePeriod } from './healthReports.ts';

const first = '2026-12-28';
const second = '2026-12-29';
const end = '2027-01-03';
const make = (date, data) => ({ date, id: data.kind, time: '08:00', ...data });
const water = make(first, { kind: 'water', ml: 500 });
const coffee = make(first, { kind: 'coffee', name: '아메리카노', time: '14:30', shots: 2, caffeine: 126, ml: 350 });
const shake = make(first, { kind: 'meal', name: '테이크핏', meal: '간식', status: '식사 완료', ml: 250, protein: 24 });
const lunch = make(second, { kind: 'meal', meal: '점심', name: '급식', school: true, status: '식사 완료', ratio: 50, protein: 30 });
const body = make(first, { kind: 'body', weight: 73.5, source: 'scale', device: '비공개 기기' });
const workout = make(first, { kind: 'exercise', name: '배구', minutes: 90, beforePain: 2, afterPain: 3, note: '비공개 메모' });
const pain = make(second, { kind: 'pain', area: '왼쪽 무릎', score: 4, timing: '운동 다음 날 아침', medication: '비공개 약명' });

test('saved and exported units distinguish nutritional estimates from body measurements and actual exercise sets', () => {
    assert.deepEqual(healthMetadata(shake), {units:{ml:'mL', protein:'g'}, estimatedFields:['protein']});
    assert.deepEqual(healthMetadata({...body,source:'inbody',protein:11}), {units:{weight:'kg',protein:'kg'},estimatedFields:[]});
    assert.deepEqual(healthMetadata(coffee).estimatedFields, ['caffeine']);
    assert.deepEqual(healthMetadata(water).estimatedFields, []);
    assert.deepEqual(healthMetadata({kind:'exercise',minutes:5,moves:[{sets:[{kg:20},{duration:2,speed:8}]}]}).units,
        {minutes:'min',kg:'kg',duration:'min',speed:'km/h'});
});

test('a Monday to Sunday report counts only measured days across a year boundary', () => {
    assert.equal(weekStart(end), first);
    const report = summarizePeriod([
        water, coffee, shake, lunch, body, workout, pain, make(second, { kind: 'alcohol', name: '금주' }),
        make(first, { kind: 'body', source: 'inbody', weight: 72.5 }),
        make(first, { kind: 'meal', status: '결식', meal: '아침' }),
        make(first, { kind: 'sleep', bed: '23:40', wake: '06:40', condition: 4 }),
        make(first, { kind: 'pain', area: '왼쪽 발바닥', score: 0 }),
        make('2027-01-04', { kind: 'water', ml: 3000 }),
    ], settings, first, end);
    assert.equal(report.length, 7);
    assert.equal(report.water.mean, 500);
    assert.equal(report.beverages.mean, 1100);
    assert.equal(report.protein.count, 2);
    assert.equal(report.protein.mean, (24 + 15) / 2);
    assert.equal(report.weight.count, 1);
    assert.equal(report.weight.mean, 73);
    assert.equal(report.sober, 1);
    assert.equal(report.drank, 0);
    assert.equal(report.skipped, 1);
    assert.equal(report.sleep.mean, 420);
    assert.equal(report.condition.mean, 4);
    assert.equal(report.minutes.total, 90);
    assert.equal(report.volleyball, 1);
    assert.equal(report.knee.mean, (2.5 + 4) / 2);
    assert.equal(report.kneeMax, 4);
    assert.equal(report.leftFoot.mean, 0);
    assert.equal(report.rightFoot.mean, undefined);
});

test('goal achievements use the target in effect that day, inactive and absent days are not counted', () => {
    const updated = updateSettings(settings, { waterGoal: 400 }, second);
    const disabled = updateSettings(updated, { disabled: ['waterGoal'] }, end);
    const report = summarizePeriod([water, { ...water, date: second }, { ...water, date: end }], disabled, first, end);
    assert.equal(report.water.count, 3);
    assert.equal(report.waterHits, 1);
    assert.equal(report.proteinHits, undefined);
});

test('only morning observations are matched to exercise, preserving a zero pain level', () => {
    const rows = followingDays([
        workout, pain, { ...pain, timing: '기상 직후', score: 0 },
        { ...pain, timing: '운동 직후', score: 9 }, { ...pain, area: '왼쪽 발바닥' },
        make(second, { kind: 'sleep', bed: '23:40', wake: '06:40', symptoms: ['숙취'], condition: 2 }),
    ], first, end, '왼쪽 무릎');
    assert.deepEqual(rows[0].before, [2]);
    assert.deepEqual(rows[0].after, [3]);
    assert.deepEqual(rows[0].morning, [4, 0]);
    assert.deepEqual(rows[0].next.symptoms, ['숙취']);
    assert.equal(rows[0].next.sleep, 420);
});

test('today and recent seven-day copy reflect sources once, excluding photos, identifiers and optional notes', () => {
    const entries = [water, coffee, shake, lunch, body, { ...workout, scheduleId: '비공개 일정' },
        { ...pain, id: '비공개 문서', photo: '비공개 첨부' }];
    const daily = healthCopy(entries, settings, first, first, sectionKeys, false, first);
    assert.match(daily, /오늘의 건강 기록/);
    assert.match(daily, /순수 물 500 \/ 1,500mL/);
    assert.match(daily, /전체 음료 1,100mL/);
    assert.match(daily, /기록된 단백질 24 \/ 120g/);
    assert.match(daily, /마지막 카페인 14:30/);
    assert.doesNotMatch(daily, /비공개|급식/);
    const week = healthCopy(entries, settings, first, end, sectionKeys);
    assert.match(week, /단백질 평균 19.5g, 총 39g \(7일 중 2일 기록\)/);
    assert.match(week, /왼쪽 무릎 4\/10/);
    assert.doesNotMatch(week, /비공개/);
    const exercise = healthCopy(entries, settings, first, end, ['exercise']);
    assert.match(exercise, /배구 · 90분/);
    assert.doesNotMatch(exercise, /비공개|통증|무릎|음료|아메리카노|체중|단백질/);
    const withNotes = healthCopy(entries, settings, first, end, ['pain', 'exercise'], true);
    assert.match(withNotes, /비공개 메모/);
    assert.match(withNotes, /비공개 약명/);
    assert.doesNotMatch(withNotes, /비공개 일정|비공개 기기|비공개 문서|비공개 첨부/);
});

test('planned sessions and missing days do not generate workouts or a sober streak', () => {
    const draft = make(first, { kind: 'exercise', name: '헬스', minutes: 40, moves: [
        { region: '등', name: '랫풀다운', mode: 'weight', sets: [{ done: false, reps: 12, kg: 25 }] },
    ] });
    const empty = summarizePeriod([draft], settings, first, end);
    assert.equal(empty.gym, 0);
    assert.equal(empty.exerciseDays, 0);
    assert.equal(empty.sober, 0);
    assert.equal(empty.minutes.count, 0);
    assert.equal(empty.water.mean, undefined);
    assert.doesNotMatch(healthCopy([draft], settings, first, end, ['exercise', 'alcohol']), /금주|헬스|랫풀다운/);
});
