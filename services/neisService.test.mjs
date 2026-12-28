import test from 'node:test';
import assert from 'node:assert/strict';
import { getMealInfo, searchSchool } from './neisService.ts';

test('school lunch returns a normal empty result on days without service and reads published rows', async t => {
    const row = { DDISH_NM:'테스트 메뉴' };
    const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({RESULT:{CODE:'INFO-200'}}));
    const errors = t.mock.method(console, 'error', () => {});
    assert.equal(await getMealInfo('X','0000000','2026-12-28'),null);
    assert.equal(errors.mock.callCount(),0);
    mock.mock.mockImplementation(async url => {
        const api = new URL(url).pathname.split('/').at(-1);
        return Response.json({[api]: [{head:[{}, {RESULT:{CODE:'INFO-000'}}]}, {row:[row]}]});
    });
    assert.deepEqual(await getMealInfo('X','0000000','2026-12-24'),[row]);
    assert.deepEqual(await searchSchool('X','테스트'),[row]);
});
