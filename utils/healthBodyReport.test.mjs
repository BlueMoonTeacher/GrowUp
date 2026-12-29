import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultHealthSettings, goalsAt, updateSettings } from './healthLog.ts';
import { metrics, sortByStamp } from './healthReports.ts';
import { bodyChange, bodyGoal, bodySeries, bodyTicks, environment, periodComparison, periods, startForPeriod } from './healthBodyReport.ts';

const record = (id, date, values) => ({ kind: 'body', source: 'inbody', id, date, time: '07:00', ...values });

test('report preferences preserve the selected order and only store up to five known metrics', () => {
    const picked = updateSettings(defaultHealthSettings, { bodyPins: ['score', 'bmi', 'score', 'other', 'water', 'muscle', 'fat', 'fatRate'] });
    assert.deepEqual(picked.bodyPins, ['score', 'bmi', 'water', 'muscle', 'fat']);
    assert.deepEqual(updateSettings(picked, { cupMl: 350 }).bodyPins, picked.bodyPins);
    assert.deepEqual(picked.versions, {});
    assert.equal(updateSettings(picked, { bodyPins: [] }).bodyPins, undefined);
});

test('periods include the chosen date and clamp month ends and leap years', () => {
    assert.deepEqual(periods.map((p) => startForPeriod('2024-05-31', p, '2020-01-01')), [
        '2024-05-25', '2024-05-02', '2024-03-01', '2023-12-01', '2023-06-01', '2020-01-01',
    ]);
    assert.equal(startForPeriod('2024-02-29', '최근 1년'), '2023-03-01');
    assert.equal(startForPeriod('2025-01-02', '최근 7일'), '2024-12-27');
    assert.equal(startForPeriod('2025-01-02', '전체'), '2025-01-02');
});

test('measurement labels distinguish sources and devices without modifying saved conditions', () => {
    const conditions = Object.freeze(['운동 전', '공복']);
    const sample = record('a', '2024-01-07', { conditions, device: '기기 A' });
    assert.equal(environment(sample), '인바디 · 기기 A · 공복 · 운동 전');
    assert.equal(environment({ ...sample, conditions: ['공복', '운동 전'] }), environment(sample));
    assert.equal(environment({ ...sample, source: 'scale' }), '체중계 · 기기 A · 공복 · 운동 전');
    assert.equal(environment(record('b', '2024-01-08', {})), '인바디');
});

test('goal lines use the supplied historical settings, honoring disabled and coincident bounds', () => {
    const changed = updateSettings(defaultHealthSettings, {
        minWeight: 71, maxWeight: 71, disabled: ['muscleGoal'], fatGoal: 17,
    }, '2025-01-01');
    const old = goalsAt(changed, '2024-12-31');
    const current = goalsAt(changed, '2025-01-01');
    assert.deepEqual(bodyGoal('weight', old), [72, 74]);
    assert.deepEqual(bodyGoal('weight', current), [71]);
    assert.deepEqual(bodyGoal('muscle', old), [35]);
    assert.deepEqual(bodyGoal('muscle', current), []);
    assert.deepEqual(bodyGoal('fatRate', current), [17]);
    assert.deepEqual(bodyGoal('fat', current), []);
    assert.deepEqual(bodyGoal('weight', { ...current, disabled: ['maxWeight'] }), []);
    assert.deepEqual(bodyGoal('fatRate', { ...current, disabled: ['fatGoal'] }), []);
});

test('series use the previous valid reading even before the start, preserving same-day points and zeroes', () => {
    const prior = record('a', '2024-12-26', { muscle: 30.2, weight: 70 });
    const morning = record('c', '2025-01-04', { muscle: 30.4, weight: 71, score: 0 });
    const evening = record('d', '2025-01-04', { time: '23:10', weight: 72, source: 'scale' });
    const records = Object.freeze([
        evening, prior, record('b', '2024-12-27', { muscle: NaN }), morning, record('e', '2025-01-05', { waist: 80 }),
    ].sort(sortByStamp));
    assert.deepEqual(bodySeries(records, 'muscle', '2025-01-01'), { points: [morning], previous: prior, current: morning });
    assert.deepEqual(bodySeries(records, 'weight', '2025-01-04'), { points: [morning, evening], previous: morning, current: evening });
    assert.deepEqual(bodySeries(records, 'score', '2025-01-01'), { points: [morning], previous: undefined, current: morning });
    assert.deepEqual(bodySeries(records, 'weight', '2025-01-05'), { points: [], previous: undefined, current: undefined });
    assert.deepEqual(bodySeries([], 'weight', '2025-01-05').points, []);
});

test('period comparison uses the first and last available measurements of each metric inside the range', () => {
    const records = [
        record('a', '2025-01-01', { fatRate: 19, score: 81 }),
        record('b', '2025-01-02', { fatRate: 17, score: 0 }),
        record('c', '2025-01-03', { fatRate: 18.2, weight: 66 }),
        record('d', '2025-01-03', { time: '14:00', fatRate: 16.8, conditions: ['운동 후'] }),
    ];
    const compare = key => periodComparison(bodySeries(records, key, '2025-01-02').points, key);
    assert.deepEqual(compare('fatRate'), { change: '−0.2%p', differentEnvironment: true });
    assert.equal(compare('score'), undefined);
    assert.equal(compare('weight'), undefined);
    assert.equal(compare('waist'), undefined);
    assert.deepEqual(periodComparison(records.slice(0, 2), 'score'), { change: '−81점', differentEnvironment: false });
});

test('changes distinguish percentage points, ratios and unchanged readings', () => {
    assert.equal(bodyChange(72.3, 71.2, 'weight'), '+1.1kg');
    assert.equal(bodyChange(71.2, 72.3, 'muscle'), '−1.1kg');
    assert.equal(bodyChange(15, 16.5, 'fatRate'), '−1.5%p');
    assert.equal(bodyChange(.89, .87, 'abdomen'), '+0.02');
    assert.equal(bodyChange(88, 85, 'score'), '+3점');
    assert.equal(bodyChange(71, 71, 'weight'), '변화 없음');
    assert.equal(bodyChange(.1 + .2, .3, 'abdomen'), '변화 없음');
    assert.equal(bodyChange(NaN, 1, 'weight'), '미기록');
});

test('five evenly spaced ticks leave room for every measurement and goal, including sparse and zero series', () => {
    for (const metric of metrics) {
        for (const values of [[], [NaN], [0], [0, 0], [0, 2], [73.4], [71, 73.4, 75], [0.87, .89], [1550, 1785]]) {
            const ticks = bodyTicks(values, metric);
            assert.equal(ticks.length, 5);
            assert.ok(ticks.every(Number.isFinite));
            assert.ok(ticks[0] >= 0);
            const gap = ticks[1] - ticks[0];
            assert.ok(gap > 0);
            ticks.forEach((tick, i) => assert.ok(Math.abs(tick - ticks[0] - gap * i) < 1e-8));
            for (const n of values.filter(Number.isFinite)) {
                assert.ok(ticks[0] < n || (ticks[0] === 0 && n === 0));
                assert.ok(ticks[4] > n);
            }
        }
    }
    assert.deepEqual(bodyTicks([.87, .89], 'abdomen'), [.86, .87, .88, .89, .90]);
    assert.ok(bodyTicks([4, 6], 'visceral').every(Number.isInteger));
    assert.ok(bodyTicks([80], 'score').every(Number.isInteger));
});
