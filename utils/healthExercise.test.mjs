import assert from 'node:assert/strict';
import test from 'node:test';
import {
    cardioTotals, cleanLibrary, defaultLibrary, exerciseHasWork, exerciseStats, exerciseSummary,
    plannedMovement, readExercise,
} from './healthExercise.ts';
import { defaultHealthSettings, healthTotals, readHealthInput, updateSettings } from './healthLog.ts';

const gym = { kind: 'exercise', name: '헬스', time: '19:00', minutes: 55, note: '' };
const move = (name, ...sets) => ({ ...defaultLibrary.moves.find(m => m.name === name), sets });
const done = fields => ({ done: true, ...fields });

test('legacy exercise, explicit rest and free-form sessions round-trip through health storage', () => {
    for (const name of ['근력 운동', '트레드밀', '휴식', '개인 운동']) {
        const old = { ...gym, name, minutes: name === '휴식' ? 0 : 30 };
        assert.deepEqual(readHealthInput({ ...old, id: 'ignored', uid: 'ignored' }), old);
    }
    assert.equal(exerciseStats({ ...gym, name: '휴식' }).minutes, 0);
    assert.equal(exerciseStats({ ...gym, name: '근력 운동' }).gym, true);
});

test('assistance, unilateral and total dumbbell load, sides and holds are labeled distinctly', () => {
    const entry = readExercise({ ...gym, moves: [
        move('어시스트 친업', done({ kg: 60, reps: 10 })),
        move('시티드 사이드 레터럴 레이즈', done({ kg: 3, reps: 15 })),
        { ...move('시티드 덤벨컬', done({ kg: 12, reps: 15 })), mode: 'bothHands' },
        move('플랭크', done({ seconds: 40 })),
        move('데드버그', done({ left: 8, right: 8 }), done({ left: 8, right: 6 })),
        move('크런치', done({ reps: 20 })),
    ] });
    const text = exerciseSummary(entry);
    for (const label of ['60kg 보조 × 10회', '한 손 3kg × 15회', '양손 합계 12kg × 15회', '40초',
        '좌우 각각 8회', '왼쪽 8회 · 오른쪽 6회', '20회']) assert.ok(text.includes(label), label);
    assert.deepEqual(exerciseStats(entry).regions, { 등: 1, 어깨: 1, 팔: 1, '복근 및 코어': 4 });
});

test('loading a previous workout never marks a set done or carries over notes, RIR or measured values', () => {
    const last = move('랫풀다운', done({ kg: 32, reps: 12, rir: '1회 가능', note: '지난 메모' }),
        done({ kg: 35, reps: 10 }), { done: false, kg: 40 });
    const copy = plannedMovement(last);
    assert.deepEqual(copy.sets, [{ done: false, kg: 32, reps: 12 }, { done: false, kg: 35, reps: 10 }]);
    const planned = readHealthInput({ ...gym, moves: [copy] });
    assert.equal(exerciseHasWork(planned), false);
    assert.equal(exerciseStats(planned).gym, false);
    assert.equal(exerciseStats(planned).sets, 0);
    assert.equal(healthTotals([planned]).minutes, 0);
    assert.doesNotMatch(exerciseSummary(planned), /kg|55분/);
    planned.moves[0].sets[0].done = true;
    assert.equal(exerciseStats(planned).sets, 1);
    assert.equal(healthTotals([planned]).minutes, 55);
    assert.match(exerciseSummary(planned), /32kg/);
    assert.doesNotMatch(exerciseSummary(planned), /35kg|40kg/);
    assert.equal(last.sets[0].note, '지난 메모');
});

test('completed intervals calculate elapsed time and independent calculated/device distances', () => {
    const treadmill = move('트레드밀 러닝',
        done({ speed: 6, duration: 5, incline: 0, distance: 0.4, heartRate: 120 }),
        done({ speed: 10, duration: 5, incline: 1, distance: 0.8 }),
        { done: false, speed: 12, duration: 20, distance: 4 });
    const entry = readExercise({ ...gym, minutes: 0, moves: [treadmill] });
    const totals = cardioTotals(entry.moves[0].sets);
    assert.equal(totals.duration, 10);
    assert.equal(totals.calculated.toFixed(3), '1.333');
    assert.equal(totals.device.toFixed(1), '1.2');
    assert.equal(exerciseStats(entry).minutes, 10);
    assert.equal(exerciseStats(entry).cardio, 10);
    assert.equal(exerciseStats(entry).sets, 0);
    assert.equal(exerciseStats({ ...entry, minutes: 45 }).minutes, 45);
    assert.match(exerciseSummary(entry), /계산 1.333km · 기기 1.2km/);
    const bike = move('실내 자전거', done({ speed: 12, duration: 5 }));
    const mixed = readExercise({ ...entry, moves: [treadmill, bike] });
    assert.equal(exerciseStats(mixed).minutes, 15);
    assert.match(exerciseSummary(mixed), /유산소 합계 15분 · 계산 2.333km · 기기 입력 구간 1.2km/);
    assert.equal(plannedMovement(treadmill).sets[0].distance, undefined);
    assert.equal(readExercise({ ...entry, time: '23:50', endTime: '00:15' }).minutes, 25);
});

test('volleyball optional fields, unrecorded pain and zero pain remain distinct and copy controls omit private details', () => {
    const game = readExercise({ ...gym, name: '배구', games: 3, positions: ['레프트', '세터'], jumps: 0,
        scores: { '전체 만족도': 3, '언더 리시브': 5 }, shoulder: 2, beforePain: 0, strengths: '기록 소감', note: '비공개' });
    assert.equal(exerciseStats(game).beforePain, 0);
    assert.equal(exerciseStats(game).afterPain, undefined);
    assert.equal(exerciseStats(game).scores['토스 정확도'], undefined);
    assert.match(exerciseSummary(game), /운동 전 왼쪽 무릎 0\/10/);
    assert.doesNotMatch(exerciseSummary(game, false, false), /어깨|무릎|기록 소감|비공개/);
    assert.doesNotMatch(exerciseSummary({ ...gym, moves: [move('랫풀다운', done({ note: '비공개' }))] }, false, false), /비공개/);
    assert.equal(readExercise({ ...game, scores: { '언더 리시브': 0 } }), undefined);
    const coaching = readExercise({ ...gym, name: '농구 지도', minutes: 40, coaching: '설명 및 관찰 위주' });
    assert.equal(exerciseStats(coaching).basketball, true);
    assert.equal(exerciseStats(coaching).cardio, 0);
    assert.equal(coaching.intensity, undefined);
});

test('movement library keeps custom order and routines independently from historical data', () => {
    assert.equal(defaultLibrary.moves.length, 28);
    assert.equal(defaultLibrary.routines.length, 4);
    assert.deepEqual(cleanLibrary(defaultLibrary), defaultLibrary);
    const added = { name: '직접 등록', mode: 'hold', region: '기타' };
    const library = { moves: [added, ...defaultLibrary.moves.slice(1).reverse()], favorites: ['직접 등록', '랫풀다운'],
        routines: [...defaultLibrary.routines, { name: '내 루틴', items: [added] }] };
    const settings = updateSettings(defaultHealthSettings, { library });
    assert.deepEqual(settings.library.favorites, ['직접 등록']);
    assert.deepEqual(settings.library.moves[0], added);
    assert.deepEqual(settings.library.routines.at(-1).items, [added]);
    assert.equal(settings.library.routines[0].items[0].name, '랫풀다운');
    assert.equal(cleanLibrary({ ...library, moves: [added, added] }), undefined);
});

test('malformed nested measurements are rejected and unrelated metadata is removed', () => {
    for (const invalid of [{ kg: -1 }, { kg: Infinity }, { reps: 1.5 }, { done: 'yes' }, { rir: 'wrong' }])
        assert.equal(readExercise({ ...gym, moves: [move('랫풀다운', done(invalid))] }), undefined);
    const record = readExercise({ ...gym, moves: [move('랫풀다운', done({ kg: 20, speed: 10, id: 'ignored' }))] });
    assert.deepEqual(record.moves[0].sets, [{ done: true, kg: 20 }]);
    assert.equal(readExercise({ ...gym, beforePain: 11 }), undefined);
    assert.equal(readExercise({ ...gym, endTime: '25:00' }), undefined);
});
