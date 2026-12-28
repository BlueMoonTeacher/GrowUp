import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultHealthSettings, healthTotals, readHealthInput, readHealthSettings } from './healthLog.ts';

const coffee = { kind: 'coffee', time: '07:30', name: '아메리카노', ml: 350, shots: 2, caffeine: 126 };
const rest = { kind: 'exercise', time: '19:30', name: '휴식', minutes: 0, note: '' };

test('daily totals count cups and recorded caffeine separately from water and movement', () => {
    assert.deepEqual(healthTotals([]), { water: 0, coffee: 0, cups: 0, caffeine: 0, minutes: 0 });
    const entries = [
        coffee, { ...coffee, ml: 200, shots: 1, caffeine: 5 },
        { kind: 'water', ml: 250 }, { kind: 'water', ml: 500 },
        { ...rest, name: '걷기', minutes: 20 }, { ...rest, name: '달리기', minutes: 15 }, rest,
    ];
    assert.deepEqual(healthTotals(entries), { water: 750, coffee: 550, cups: 2, caffeine: 131, minutes: 35 });
});

test('only recognized fields persist, including rest days and caffeine-free coffee', () => {
    assert.deepEqual(readHealthInput({ ...coffee, id: 'elsewhere', date: '2026-05-01' }), coffee);
    assert.deepEqual(readHealthInput({ ...coffee, kind: 'water' }), { kind: 'water', time: '07:30', ml: 350 });
    assert.deepEqual(readHealthInput(rest), rest);
    assert.equal(readHealthInput({ ...coffee, shots: 0, caffeine: 0 }).caffeine, 0);
    assert.deepEqual(readHealthSettings(defaultHealthSettings), defaultHealthSettings);
});

test('invalid times and nonfinite or negative amounts are rejected', () => {
    for (const invalid of [{ time: '24:00' }, { time: '9:03' }, { ml: 0 }, { caffeine: NaN }, { shots: -1 }]) {
        assert.equal(readHealthInput({ ...coffee, ...invalid }), undefined);
    }
    assert.equal(readHealthInput({ ...rest, minutes: -1 }), undefined);
    assert.equal(readHealthSettings({ ...defaultHealthSettings, waterGoal: 0 }), undefined);
    assert.equal(readHealthSettings({ ...defaultHealthSettings, mgPerShot: Infinity }), undefined);
});

import { goalsAt, updateSettings, hippoMessage, seoulTime, seoulDate, weekStart } from './healthLog.ts';

test('Korean midnight, Monday and week crossing a year are independent of the browser time zone', () => {
    const midnight = new Date('2026-12-27T15:00:00Z');
    assert.equal(seoulTime(midnight), '00:00');
    assert.equal(seoulDate(midnight), '2026-12-28');
    assert.equal(weekStart('2027-01-03'), '2026-12-28');
    assert.equal(weekStart('2027-01-04'), '2027-01-04');
});

test('upgrading preferences preserves custom amounts and changing a goal keeps historical denominators', () => {
    const old = readHealthSettings({waterGoal:1900, cupMl:300, coffeeMl:420, shots:1, mgPerShot:55});
    assert.equal(old.cupMl, 300);
    assert.equal(old.coffeeMl, 420);
    assert.equal(old.proteinGoal, 120);
    const next = updateSettings(old, {waterGoal:1800,disabled:['proteinGoal']}, '2026-12-28');
    const last = updateSettings(next, {calendar:true,waterGoal:1700}, '2026-12-29');
    assert.equal(goalsAt(last, '2026-12-25').waterGoal, 1900);
    assert.deepEqual(goalsAt(last, '2026-12-27').disabled, []);
    assert.equal(goalsAt(last, '2026-12-28').waterGoal, 1800);
    assert.equal(goalsAt(last, '2026-12-29').waterGoal, 1700);
    assert.deepEqual(goalsAt(last, '2026-12-29').disabled, ['proteinGoal']);
    assert.equal(updateSettings(last, {minWeight:80,maxWeight:75}), undefined);
    assert.equal(updateSettings(last, {sleepGoal:0}), undefined);
});

test('body composition is never seeded and scale inputs cannot be interpreted as InBody', () => {
    const body = {kind:'body',time:'11:02',source:'scale'};
    assert.equal(readHealthInput(body), undefined);
    assert.deepEqual(readHealthInput({...body,weight:70,muscle:27,student:'private'}), {...body,weight:70});
    assert.equal(readHealthInput({...body,source:'inbody',fatRate:101}), undefined);
    assert.equal(readHealthInput({...body,source:'inbody',waist:79}).waist, 79);
});

test('water message changes through each interval including completion', () => {
    assert.equal(new Set([0, 1, 26, 51, 76, 100].map(hippoMessage)).size, 6);
    for (const n of [25,50,75,99]) assert.equal(hippoMessage(n), hippoMessage(n-1));
    assert.equal(hippoMessage(100), hippoMessage(120));
});
