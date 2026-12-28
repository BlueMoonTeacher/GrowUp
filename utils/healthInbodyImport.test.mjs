import { test } from 'node:test';
import assert from 'node:assert/strict';
import writeXlsxFile from 'write-excel-file/node';
import { parseInbodyFile } from './healthInbodyImport.ts';

const parse = (data, name = '인바디.csv') => parseInbodyFile(new File([data], name));

test('Korean CSV reads dates, labels and quoted nutrition-independent InBody metrics without personal text', async () => {
    const table = [
        '\ufeff측정 내역', '',
        '검사일시,이름,체중(kg),골격근량(kg),체지방량(kg),체지방률(%),BMI(kg/㎡),내장지방 레벨,복부지방률,체수분(L),단백질량(kg),무기질(kg),기초대사량(kcal),허리둘레(cm),인바디 점수,메모',
        '2022. 1. 3. 오후 1:02:03,가상인,75,30,15,20%,22,5,.83,40,12,3.4,"1,600",81,73,"내용, 두 줄\n테스트"',
    ].join('\r\n');
    const result = await parse(table);
    assert.deepEqual(result, { skipped: 0, rows: [{ date: '2022-01-03', input: {
        kind: 'body', source: 'inbody', time: '13:02', weight: 75, muscle: 30, fat: 15, fatRate: 20, bmi: 22,
        visceral: 5, abdomen: .83, water: 40, protein: 12, minerals: 3.4, metabolic: 1600, waist: 81, score: 73,
    }}] });
});

test('semicolon delimited units row, comma decimals, two readings per day, and AM/PM', async () => {
    const result = await parse([
        'sep=;',
        '1. ID;5. Test Date;6. Test Time;Weight;SMM (Skeletal Muscle Mass);PBF (Percent Body Fat);Weight Control',
        ';;;kg;kg;%;kg',
        'same;2021/5/1;03:04 PM;72,4;31,2;21,5;999',
        'same;2021/5/1;06:00 AM;72,3;31,2;20,8;999',
    ].join('\n'));
    assert.equal(result.skipped, 0);
    assert.deepEqual(result.rows.map(({ date, input }) => [date, input.time, input.weight, input.muscle, input.fatRate]),
        [['2021-05-01', '15:04', 72.4, 31.2, 21.5], ['2021-05-01', '06:00', 72.3, 31.2, 20.8]]);
    assert.doesNotMatch(JSON.stringify(result), /same|999/);
});

test('actual XLSX reads native dates, formatted percent, Excel serial day and time, and an optional cover sheet', async () => {
    const workbook = await writeXlsxFile([
        { sheet: '안내', data: [['안내 문구']] },
        { sheet: '측정', data: [
            ['InBody'], ['Date / Time', 'Weight (kg)', 'Body Fat Mass (kg)', 'PBF (%)', 'InBody Score'],
            [{ type: Date, value: new Date('2022-04-10T13:12:00Z'), format: 'yyyy-mm-dd hh:mm:ss' },
                60, 12, { type: Number, value: .20, format: '0.00%' }, 75],
            [44927.5, 59, null, 19.1, 78],
        ]},
    ]).toBuffer();
    const result = await parse(workbook, '측정.XLSX');
    assert.deepEqual(result.rows.map(r => [r.date, r.input.time, r.input.fat, r.input.fatRate, r.input.score]),
        [['2022-04-10', '13:12', 12, 20, 75], ['2023-01-01', '12:00', undefined, 19.1, 78]]);
    assert.equal(result.skipped, 0);
});

test('CP949, compact KST, ISO time zones, and tab-separated files', async () => {
    const cp949 = Buffer.concat([Buffer.from('c3f8c1a4c0cfbdc32cc3bcc1df286b6729', 'hex'), Buffer.from('\n20230101093000,70.3')]);
    const cp = await parse(cp949);
    assert.equal(cp.rows[0].input.time, '09:30');
    const tsv = await parse('날짜\t체중\n2022-12-31T23:05:00Z\t70\n2023년 1월 2일\t70.5', 'test.tsv');
    assert.deepEqual(tsv.rows.map(r => [r.date, r.input.time]), [['2023-01-01', '08:05'], ['2023-01-02', '00:00']]);
});

test('malformed, future or physically inconsistent rows are skipped whole', async () => {
    const result = await parse([
        '일시,체중,골격근량,체지방률',
        '2021-02-29,70,30,25', '2022-02-21 25:01,72,30,20', '2099-01-01,80,20,25',
        '2022-02-21,50,60,20', '2022-02-21,70,-1,20', '2022-02-21,70,20,101',
        '2022-02-21,70,=1+1,20', '2022-02-21,,,', '2022-02-21,80,,22.4',
    ].join('\n'));
    assert.equal(result.skipped, 8);
    assert.deepEqual(result.rows, [{ date: '2022-02-21', input: { kind: 'body', source: 'inbody', time: '00:00', weight: 80, fatRate: 22.4 } }]);
});

test('ambiguous users and units, wrong workbook types, and missing columns produce safe localized errors', async () => {
    await assert.rejects(parse('ID,Date,Weight\none,2020-12-01,60\ntwo,2020-12-02,65'), /여러 사람/);
    await assert.rejects(parse('Date,Weight (lb)\n2020-12-01,150'), /단위/);
    await assert.rejects(parse('이름,키,성별\nA,170,M'), /측정일/);
    await assert.rejects(parse('fake', 'test.xls'), /XLSX/);
    await assert.rejects(parse('fake', 'test.xlsx'), /엑셀/);
    const data = [['측정일', '체중'], ['2020-12-01', 65]];
    const twoSheets = await writeXlsxFile([{ sheet: 'A', data }, { sheet: 'B', data }]).toBuffer();
    await assert.rejects(parse(twoSheets, 'test.xlsx'), /여러 시트/);
});

test('repeated headers and unquoted decimal commas cannot shift measurements into other fields', async () => {
    const repeated = 'Date,Weight\n2021-01-01,60\nDate,Weight\n2022-01-01,70';
    await assert.rejects(parse(repeated), /여러 개/);
    const result = await parse('검사일,체중,골격근량\n2022-01-01,70,5,34,7\n2022-01-02,"70,5","34,7"');
    assert.equal(result.skipped, 1);
    assert.equal(result.rows[0].input.weight, 70.5);
    assert.equal(result.rows[0].input.muscle, 34.7);
});
