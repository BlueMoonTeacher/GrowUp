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
