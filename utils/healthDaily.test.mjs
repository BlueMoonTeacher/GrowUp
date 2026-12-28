import test from 'node:test';
import assert from 'node:assert/strict';
import {
    alcoholGrams, alcoholPresets, coffeePresets, dailyStats, dailySummary,
    defaultDaily, foodPresets, mealTotals, proteinProgress, readDaily, sleepMinutes,
} from './healthDaily.ts';

const water = { kind: 'water', time: '09:00', ml: 500 };
const coffee = { kind: 'coffee', time: '08:00', name: '아메리카노', ml: 350, caffeine: 126, shots: 2 };
const shake = { ...foodPresets[0], time: '10:00' };

test('protein progress distinguishes missing, zero, partial and complete before rounding', () => {
    assert.equal(proteinProgress(undefined, 120).percent, '—');
    assert.equal(proteinProgress(0, 120).caption, '목표까지 120g 남았어요.');
    assert.deepEqual(proteinProgress(86, 120), {percent: '72%', caption: '목표까지 34g 남았어요.'});
    assert.equal(proteinProgress(86.1, 120).caption, '목표까지 33.9g 남았어요.');
    assert.deepEqual(proteinProgress(119.999, 120), {percent: '99%', caption: '목표까지 0.001g 남았어요.'});
    for (const total of [120, 125]) assert.equal(proteinProgress(total, 120).caption, '단백질 목표를 달성했어요.');
});

test('legacy drinks retain all recorded values and a single food entry drives both totals', () => {
    assert.deepEqual(readDaily({...coffee, date: '2026-12-26', id: 'old'}), coffee);
    const history = [water, coffee, shake];
    const stats = dailyStats(history);
    assert.equal(stats.beverages, 1100);
    assert.equal(stats.protein, 24);
    assert.equal(stats.coffee, 350);
    assert.equal(stats.cups, 1);
    assert.equal(stats.caffeine, 126);
    assert.equal(stats.lastCaffeine, '08:00');
    history[2] = {...shake, quantity: 2};
    assert.equal(dailyStats(history).beverages, 1350);
    assert.equal(dailyStats(history).protein, 48);
    history.pop();
    assert.equal(dailyStats(history).beverages, 850);
    assert.equal(dailyStats(history).protein, undefined);
});

test('non-coffee caffeine, decaf and drinks do not inflate the cup count or last caffeine time', () => {
    const stats = dailyStats([coffee,
        {...coffeePresets.at(-1), time: '12:30', ml: 250, caffeine: 40},
        {...coffee, time: '14:30', caffeine: 0},
        {...shake, name: '차', protein: undefined, ml: 200}]);
    assert.equal(stats.beverages, 1150);
    assert.equal(stats.cups, 2);
    assert.equal(stats.coffee, 700);
    assert.equal(stats.caffeine, 166);
    assert.equal(stats.lastCaffeine, '12:30');
});

test('school serving ratio scales each measured nutrient once and never turns missing nutrition into zero', () => {
    const lunch = readDaily({...foodPresets.at(-1), protein: 28, ratio: 75, kcal: 840, carbs: 100, fat: 20});
    const egg = foodPresets[1];
    assert.deepEqual(mealTotals(lunch), {protein: 21, kcal: 630, carbs: 75, fat: 15});
    const stats = dailyStats([lunch, egg]);
    assert.equal(stats.protein, 27);
    assert.equal(stats.kcal, 630);
    assert.equal(dailyStats([{...lunch, ratio: 35}]).protein, 9.8);
    const plain = readDaily({...defaultDaily('meal', '12:00'), name: '밥'});
    const proteinOnly = readDaily({...defaultDaily('meal', '12:00'), protein: 10.5});
    assert.equal(proteinOnly.name, '단백질 직접 입력');
    assert.equal(dailyStats([proteinOnly]).protein, 10.5);
    assert.equal(plain.meal, '점심');
    assert.equal(dailyStats([plain]).kcal, undefined);
    assert.equal(dailyStats([{...plain, protein: 0}]).protein, 0);
    assert.equal(dailyStats([{...plain, status: '미기록'}]).skipped, 0);
    const missed = readDaily({...lunch, status: '결식'});
    assert.equal(dailyStats([missed]).protein, undefined);
    assert.equal(dailyStats([missed]).skipped, 1);
    assert.equal(dailyStats([missed, lunch]).skipped, 0);
});

test('night duration belongs to the wake date, naps and missing sleep remain distinct', () => {
    const night = readDaily({kind:'sleep', time:'06:40', bed:'23:40', wake:'06:40', nap:0, quality:3});
    assert.equal(sleepMinutes(night), 420);
    assert.equal(sleepMinutes({...night, bed:'01:40'}), 300);
    assert.equal(sleepMinutes({...night, bed:undefined}), undefined);
    const condition = readDaily({kind:'sleep', time:'09:30', condition:5, symptoms:['근육통','숙취'], muscles:['어깨']});
    assert.equal(dailyStats([condition]).sleep, undefined);
    assert.equal(dailyStats([condition, night]).sleep, 420);
    assert.equal(dailyStats([night, condition]).condition, 5);
    assert.match(dailySummary(night), /낮잠 없음/);
    assert.doesNotMatch(dailySummary(condition), /낮잠/);
});

test('pain is explicit, including zero, and optional sensitive fields can be excluded from sharing', () => {
    const entry = defaultDaily('pain', '10:15');
    assert.equal(readDaily(entry), undefined);
    const saved = readDaily({...entry, score:0, situations:['계단 내려가기'], timing:'기상 직후', note:'민감한 메모',
        treatment:'치료명', medication:'약 이름', hospital:true, photo:'사진', student:'학생 이름'});
    assert.match(dailySummary(saved), /왼쪽 무릎 0\/10/);
    assert.match(dailySummary(saved), /약 이름/);
    assert.doesNotMatch(dailySummary(saved, false), /민감한 메모|치료명|약 이름|병원 방문/);
    assert.equal(saved.student, undefined);
    assert.equal(saved.photo, undefined);
});

test('alcohol estimates distinguish no entry, a sober day, unknown volume and mixed drinks', () => {
    const [sober, soju, , mixed] = alcoholPresets;
    assert.equal(dailyStats([]).sober, false);
    assert.equal(dailyStats([]).alcohol, undefined);
    assert.equal(dailyStats([sober]).sober, true);
    assert.equal(dailyStats([sober]).alcohol, 0);
    assert.equal(dailyStats([alcoholPresets.at(-1)]).alcohol, undefined);
    assert.equal(alcoholGrams(soju), 50 * 16 / 100 * 0.789);
    const result = dailyStats([sober, mixed, soju]);
    assert.equal(result.sober, false);
    assert.equal(result.drank, true);
    assert.equal(result.beverages, undefined);
    assert.deepEqual(result.alcoholMl, {소주:100, 맥주:150});
    assert.ok(Math.abs(result.alcohol - (100 * 16 + 150 * 5) / 100 * 0.789) < 0.001);
});

test('daily parser keeps presets valid and rejects invalid values', () => {
    for (const p of [...foodPresets, ...coffeePresets, ...alcoholPresets]) assert.deepEqual(readDaily(p), p);
    for (const item of [
        {...coffee, shots: NaN}, {...coffee, time: '24:00'}, {...coffee, caffeine: -1},
        {...shake, ratio: 101}, {...shake, protein: Infinity}, {...shake, quantity: 0},
        {...defaultDaily('pain', '10:00'), score: 11}, {...defaultDaily('sleep', '08:00'), condition: 0},
        {...alcoholPresets[1], abv: 101},
    ]) assert.equal(readDaily(item), undefined);
});
