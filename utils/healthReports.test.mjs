import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultHealthSettings as settings, weekStart, weekThrough, shiftDay, updateSettings } from './healthLog.ts';
import { alcoholStats, dailySeries, duration, durationParts, exerciseBreakdown, followingDays, healthCopy, healthMetadata, painBreakdown, sectionKeys, summarizePeriod, waterByTime, weeklyMeasures } from './healthReports.ts';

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

const drink = (date, name = '맥주') => make(date, { kind: 'alcohol', name });
const sleep = (date, values) => make(date, { kind: 'sleep', ...values });

test('pain breakdown counts recorded days equally, keeps raw peaks and links the original entries', () => {
    const knee = '왼쪽 무릎';
    const foot = { ...pain, area: '왼쪽 발바닥', score: 0, id: 'foot' };
    const zero = { ...pain, score: 0 };
    const days = dailySeries([zero, workout, foot, make(end, {kind:'exercise', name:'휴식', beforePain:10}),
        make(end, {kind:'exercise', name:'헬스', afterPain:9, moves:[{sets:[{done:false}]}]})], first, end);
    const report = painBreakdown(days, knee, ['왼쪽 발바닥', knee, '허리']);
    assert.deepEqual(report.series.map(d => d.mean), [2.5, 0]);
    assert.equal(report.average, 1.25);
    assert.equal(report.peak, 3);
    assert.deepEqual(report.peakDays, [first]);
    assert.equal(report.count, 3);
    assert.deepEqual(report.observations, [zero, workout]);
    assert.deepEqual(report.areas, [
        {name:'왼쪽 발바닥', days:1, average:0}, {name:knee, days:2, average:1.25},
        {name:'허리', days:0, average:undefined},
    ]);
    const custom = painBreakdown(days, '허리', []);
    assert.equal(custom.average, undefined);
    assert.deepEqual(custom.observations, []);
    assert.deepEqual(custom.areas.map(r => r.name), ['허리', knee, '왼쪽 발바닥']);
    assert.deepEqual(painBreakdown(days, foot.area, []).observations, [foot]);
});

test('time labels keep zero, missing, rounded and whole-hour durations distinct', () => {
    assert.deepEqual(durationParts(463), [{value: 7, unit: '시간'}, {value: 43, unit: '분'}]);
    assert.deepEqual([undefined, 0, 45, 59.9, 463].map(duration), ['미기록', '0분', '45분', '1시간', '7시간 43분']);
});

test('six-hour water totals count only plain water and leave missing periods blank', () => {
    const at = (time, ml = 250) => ({...water, time, ml});
    assert.deepEqual(waterByTime([at('12:00'), coffee, shake, at('06:00')]), [
        {from: 0, ml: undefined}, {from: 6, ml: 250}, {from: 12, ml: 250}, {from: 18, ml: undefined},
    ]);
    const entries = [at('00:00', 100), at('05:59'), at('11:59', 150), at('17:59'), at('18:00'), at('23:59')];
    assert.deepEqual(waterByTime(entries).map(slot => slot.ml), [350, 150, 250, 500]);
    assert.ok(waterByTime([]).every(slot => slot.ml === undefined));
});

test('weekly totals run through Sunday for past weeks and through today in a current week', () => {
    assert.equal(weekThrough(first, second), second);
    assert.equal(weekThrough(first, end), end);
    assert.equal(weekThrough(second, shiftDay(end, 3)), end);
});

test('exercise breakdown sums sessions once, preserving rest, unmeasured, planned and missing days', () => {
    const gym = {kind: 'exercise', name: '근력 운동', minutes: 45, moves: [
        {region: '등', name: '랫풀다운', mode: 'weight', sets: [{done:true}, {done:false}]},
        {region: '팔', name: '컬', mode: 'reps', sets: [{done:true}, {done:true}]},
        {region: '유산소', name: '걷기', mode: 'cardio', sets: [{done:true, duration:15}]},
    ]};
    const history = [
        workout, make(first, gym), make(second, {kind: 'exercise', name: '휴식', minutes: 0}),
        make(shiftDay(first, 2), {...gym, moves:[{...gym.moves[0], sets:[{done:false}]}]}),
        make(shiftDay(first, 3), {...gym, name: '헬스', minutes: 0, moves: []}),
        make(shiftDay(first, 5), {kind: 'exercise', name:'기타 운동', otherName:'수영', minutes:30}),
        make(end, {...gym, name: '헬스', minutes: 10}),
        {...workout, date: shiftDay(end, 1)},
    ];
    const report = summarizePeriod(history, settings, first, end);
    const weekly = exerciseBreakdown(report);
    assert.equal(report.activeDays, 4);
    assert.equal(report.cardio, 30);
    assert.deepEqual(weekly.days.map(d => d.status), ['운동','휴식','예정','운동','미기록','운동','운동']);
    assert.deepEqual(weekly.days.map(d => d.minutes), [135,undefined,undefined,undefined,undefined,30,10]);
    assert.deepEqual(weekly.days.map(d => d.sets), [3,undefined,undefined,undefined,undefined,undefined,3]);
    assert.deepEqual(weekly.times, [['배구',90],['헬스',55],['수영',30]]);
    assert.deepEqual(weekly.sets, [['팔',4],['등',2]]);
    assert.equal(weekly.times.reduce((n, [,time]) => n + time, 0), report.minutes.total);
});

test('weekly grid keeps weekday alignment, dated goals, zeroes and unrecorded days across years', () => {
    const thursday = shiftDay(first, 3);
    const changed = updateSettings(settings, {waterGoal: 500, disabled: ['proteinGoal']}, thursday);
    const history = [water, {...water, date: thursday}, {...shake, protein: 0},
        sleep(second, {bed: '22:00', wake: '05:30'}), {...coffee, date: second}, {...shake, date: thursday}];
    const report = summarizePeriod(history, changed, first, end);
    const week = weeklyMeasures(report, changed, '2027-01-01');
    assert.deepEqual(week.map(d => d.water.state), ['below','missing','missing','met','missing','future','future']);
    assert.equal(week[6].date, end);
    assert.equal(week[1].sleep.state, 'met');
    assert.equal(week[0].protein.value, 0);
    assert.equal(week[0].protein.state, 'below');
    assert.equal(week[3].protein.state, 'off');
    assert.equal(week[3].protein.value, 24);
    assert.equal(week.filter(d => d.water.state === 'met').length, report.waterHits);
});

test('alcohol counts distinct dates from Monday and in the inclusive trailing 30 days, not future dates', () => {
    const stats = alcoholStats([
        drink(shiftDay(second, -30)), drink(shiftDay(second, -29)),
        drink(shiftDay(first, -1)), drink(first, '금주'), drink(first, '금주'),
        drink(second, '소주'), drink(second), drink(second, '금주'), drink(end),
    ], second);
    assert.equal(stats.weekDays, 1);
    assert.equal(stats.weekMarked, 2);
    assert.equal(stats.monthDays, 3);
    assert.equal(stats.monthMarked, 4);
    assert.equal(stats.streak, 1);
});

test('next-day sleep and condition use independent samples and exclude observations beyond the selected day', () => {
    const stats = alcoholStats([
        drink(shiftDay(end, -30)), sleep(shiftDay(end, -29), { condition: 1 }),
        drink(shiftDay(end, -29)), sleep(shiftDay(end, -28), { bed: '23:40', wake: '06:40', condition: 3 }),
        drink(first), drink(first, '소주'), sleep(second, { bed: '00:30', wake: '05:30' }),
        drink(second), sleep(shiftDay(second, 1), { condition: 5 }),
        drink(shiftDay(end, -2)), sleep(end, { condition: 1, bed: '22:00', wake: '06:00' }),
        drink(end), sleep(shiftDay(end, 1), { condition: 2, bed: '22:00', wake: '06:00' }),
    ], end);
    assert.deepEqual(stats.sleep, { count: 2, mean: 360, total: 720, max: 420 });
    assert.deepEqual(stats.condition, { count: 2, mean: 4, total: 8, max: 5 });
});

test('unmarked days are distinct from explicit sober days and break a drinking streak', () => {
    const unknown = alcoholStats([water, sleep(first, { condition: 4 })], first);
    assert.equal(unknown.streak, undefined);
    assert.equal(unknown.weekMarked, 0);
    assert.equal(unknown.monthMarked, 0);
    assert.equal(unknown.sleep.mean, undefined);
    assert.equal(unknown.condition.count, 0);
    assert.equal(alcoholStats([drink(first), drink(second, '금주')], second).streak, 0);
    assert.equal(alcoholStats([drink(shiftDay(first, -2)), drink(first), drink(second)], second).streak, 2);
    assert.equal(alcoholStats([drink(first)], second).streak, undefined);
});

test('a continuous recorded streak can extend past both calendar and rolling windows', () => {
    const stats = alcoholStats(Array.from({ length: 35 }, (_, i) => drink(shiftDay(end, -i))), end);
    assert.equal(stats.weekDays, 7);
    assert.equal(stats.monthDays, 30);
    assert.equal(stats.streak, 35);
});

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
