import test from 'node:test';
import assert from 'node:assert/strict';
import { getMealInfo, getSchoolLunch, searchSchool } from './neisService.ts';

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

const lunch = {
    DDISH_NM: '예시', CAL_INFO: '500 kcal', NTR_INFO: '단백질(g) : 20',
    MMEAL_SC_CODE: '2', MMEAL_SC_NM: '중식', MLSV_YMD: '20270104',
};
const published = rows => Response.json({
    mealServiceDietInfo: [{head: [{}, {RESULT: {CODE: 'INFO-000'}}]}, {row: rows}],
});

test('recognizes a matching lunch even when upstream fields contain whitespace and a hyphenated date', async t => {
    const row = {...lunch, MMEAL_SC_NM: ' 중식 ', MMEAL_SC_CODE: '2 ', MLSV_YMD: '2027-01-04 '};
    t.mock.method(globalThis, 'fetch', async () => published([row]));
    assert.deepEqual(await getSchoolLunch('X', 'trim', '2027-01-04'), [row]);
});

test('requests only the selected school, date and lunch period, and shares concurrent requests', async t => {
    let params;
    const mock = t.mock.method(globalThis, 'fetch', async url => {
        const target = new URL(url);
        params = target.searchParams;
        return published([
            lunch, {...lunch, MMEAL_SC_CODE: '1', MMEAL_SC_NM: '조식'},
            {...lunch, MMEAL_SC_CODE: '3', MMEAL_SC_NM: '석식'}, {...lunch, MLSV_YMD: '20270105'},
        ]);
    });
    const [first, second] = await Promise.all([
        getSchoolLunch('X', '001', '2027-01-04'), getSchoolLunch('X', '001', '20270104'),
    ]);
    assert.deepEqual([...params.keys()].sort(), [
        'ATPT_OFCDC_SC_CODE', 'KEY', 'MLSV_YMD', 'MMEAL_SC_CODE', 'SD_SCHUL_CODE', 'Type', 'pIndex', 'pSize',
    ]);
    assert.equal(params.get('ATPT_OFCDC_SC_CODE'), 'X');
    assert.equal(params.get('SD_SCHUL_CODE'), '001');
    assert.equal(params.get('MMEAL_SC_CODE'), '2');
    assert.equal(params.get('MLSV_YMD'), '20270104');
    assert.deepEqual(first, [lunch]);
    first[0].DDISH_NM = '수정';
    assert.deepEqual(second, [lunch]);
    assert.deepEqual(await getSchoolLunch('X', '001', '2027-01-04'), [lunch]);
    assert.equal(mock.mock.callCount(), 1);
    await getSchoolLunch('X', '002', '2027-01-04');
    await getSchoolLunch('Y', '001', '2027-01-04');
    assert.equal(mock.mock.callCount(), 3);
});

test('no published lunch is distinct from a request failure and the ten-minute cache expires', async t => {
    let now = Date.now();
    t.mock.method(Date, 'now', () => now);
    const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({RESULT: {CODE: 'INFO-200'}}));
    const read = () => getSchoolLunch('A', '003', '2027-01-04');
    assert.deepEqual(await read(), []);
    now += 9 * 60 * 1000;
    mock.mock.mockImplementation(async () => published([lunch]));
    assert.deepEqual(await read(), []);
    now += 60 * 1000;
    assert.deepEqual(await read(), [lunch]);
    assert.equal(mock.mock.callCount(), 2);
});

test('transport and service errors are sanitized, not cached, and legacy callers keep their null contract', async t => {
    const errors = t.mock.method(console, 'error', () => {});
    const warnings = t.mock.method(console, 'warn', () => {});
    const mock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('private-marker'); });
    const read = () => getSchoolLunch('X', '004', '2027-01-04');
    await assert.rejects(read(), /나이스에 연결/);
    assert.equal(await searchSchool('X', '예시'), null);
    assert.equal(await getMealInfo('X', '004', '2027-01-04'), null);
    mock.mock.mockImplementation(async () => new Response('private-marker', {status: 503}));
    await assert.rejects(read(), /나이스에 연결/);
    mock.mock.mockImplementation(async () => Response.json({RESULT: {CODE: 'ERROR-500', MESSAGE: 'private-marker'}}));
    await assert.rejects(read(), /나이스에서 정보를/);
    mock.mock.mockImplementation(async () => published([null]));
    await assert.rejects(read(), /정보를 읽지/);
    mock.mock.mockImplementation(async () => published([lunch]));
    assert.deepEqual(await read(), [lunch]);
    assert.equal(errors.mock.callCount() + warnings.mock.callCount(), 0);
});

test('a timed out request aborts after eight seconds and can be retried', async t => {
    let expire, duration;
    t.mock.method(globalThis, 'setTimeout', (handler, ms) => {expire = handler; duration = ms;});
    const mock = t.mock.method(globalThis, 'fetch', (_, {signal}) => new Promise((_, reject) => {
        signal.addEventListener('abort', () => reject(new Error('timeout')));
    }));
    const read = () => getSchoolLunch('X', '005', '2027-01-04');
    const pending = read();
    assert.equal(duration, 8000);
    expire();
    await assert.rejects(pending, /시간이 초과/);
    mock.mock.mockImplementation(async () => published([lunch]));
    assert.deepEqual(await read(), [lunch]);
});

test('invalid inputs never issue requests and the school lunch cache has a size limit', async t => {
    const mock = t.mock.method(globalThis, 'fetch', async () => published([lunch]));
    await assert.rejects(getSchoolLunch('X', '', '2027-01-04'));
    await assert.rejects(getSchoolLunch('X', '006', '2027-02-29'));
    await assert.rejects(getSchoolLunch('X', '006&extra=1', '20270104'));
    assert.equal(mock.mock.callCount(), 0);
    for (let i = 0; i <= 64; i++) await getSchoolLunch('B', String(i), '20270104');
    await getSchoolLunch('B', '0', '20270104');
    assert.equal(mock.mock.callCount(), 66);
});
