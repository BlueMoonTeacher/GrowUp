import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewInbody } from './healthInbodyRows.ts';
const row = (time, weight = 68) => ({date:'2026-03-06', input:{kind:'body',source:'inbody',time,weight}});
const entry = (a,source = 'inbody') => ({date:a.date,...a.input,source,id:'a'});

test('InBody review never overwrites manual measurements or imports duplicates and allows a different visit', () => {
    const stored = entry(row('11:00'));
    const rows = [row('11:00'), row('11:00', 80), row('15:00'), row('15:00'), row('00:00')];
    const result = reviewInbody(rows, [stored,entry(row('15:00'),'scale')]);
    assert.deepEqual(result.map(i => i.status),[undefined,'파일 내 중복','이미 저장됨','기존 시각과 겹침','이미 저장됨']);
    assert.equal(stored.weight,68);
});

test('conflicting file rows with the same timestamp cannot be imported', () => {
    assert.ok(reviewInbody([row('08:30'),row('08:30',71)],[]).every(i => i.status));
});
