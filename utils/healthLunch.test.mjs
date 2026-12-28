import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultHealthSettings, readHealthSettings } from './healthLog.ts';
import { offersSchoolLunch, lunchDraft, parseSchoolLunch, schoolLunchEntry, schoolLunchId } from './healthLunch.ts';
import { dailySummary, mealTotals } from './healthDaily.ts';
import { healthCopy, summarizePeriod } from './healthReports.ts';

test('weekdays offer school lunch except Korean holidays and inclusive cross-year vacations', async () => {
    const settings = {schoolLunch:true, vacations:[{start:'2026-12-28',end:'2027-01-08'}]};
    assert.equal(await offersSchoolLunch('2026-12-24', settings), true);
    for (const date of ['2026-12-25','2026-12-26','2026-12-27','2026-12-28','2027-01-05','2027-01-08']) {
        assert.equal(await offersSchoolLunch(date, settings), false);
    }
    assert.equal(await offersSchoolLunch('2027-01-11', settings), true);
    assert.equal(await offersSchoolLunch('2027-01-11', {...settings,schoolLunch:false}), false);
    const old = readHealthSettings({waterGoal:1700,cupMl:210,coffeeMl:300,shots:1,mgPerShot:60});
    assert.equal(old.schoolLunch, true);
    assert.deepEqual(readHealthSettings({...defaultHealthSettings, ...settings}).vacations,settings.vacations);
});

test('only a blank lunch draft gets school meal defaults, preserving food and manually entered nutrients', () => {
    const meal = {kind:'meal',meal:'점심',name:'',time:'12:15',status:'식사 완료'};
    const menu = {name:'밥, 두부조림',protein:32,kcal:650};
    const school = lunchDraft(meal,menu);
    assert.equal(school.school,true);
    assert.equal(school.name,menu.name);
    assert.equal(lunchDraft(meal,undefined),meal);
    assert.equal(lunchDraft({...meal,meal:'저녁'},menu).school,undefined);
    assert.equal(lunchDraft({...meal,name:'밥'},menu).name,'밥');
    assert.equal(lunchDraft({...meal,protein:18},menu).school,undefined);
    assert.equal(lunchDraft({...meal,status:'결식'},menu).name,'');
    assert.equal(lunchDraft({...meal,status:'미기록'},menu).name,'');
    assert.equal(mealTotals(lunchDraft({...meal,school:true,name:'학교 급식',ratio:75},menu)).protein,24);
    assert.equal(mealTotals(lunchDraft({...meal,quantity:1.5},menu)).protein,48);
});

test('zero protein entered by hand and a cleared ratio are preserved when the menu arrives', () => {
    const draft = {kind:'meal', meal:'점심', name:'학교 급식', school:true, time:'12:20', status:'식사 완료'};
    const menu = {name:'밥, 두부조림', protein:32};
    const edited = {...draft, protein:0};
    assert.equal(lunchDraft(edited, menu), edited);
    assert.equal(lunchDraft(draft, menu).ratio, 100);
    assert.equal(lunchDraft({...draft, ratio:undefined}, menu).ratio, undefined);
});

const day = '2026-12-24';

test('automatic lunch uses one stable per-day id and only validated menu fields', () => {
    assert.equal(schoolLunchId(day), 'school-lunch-2026-12-24');
    assert.notEqual(schoolLunchId(day), schoolLunchId('2026-12-23'));
    const lunch = schoolLunchEntry(day, {
        name: '밥, 두부조림', protein: 32, kcal: 640, carbs: 90, fat: 0,
        time: '19:00', meal: '저녁', ratio: 25, quantity: 2, ml: 500, note: '제외할 메모', id: 'extra',
    });
    assert.deepEqual(lunch, {
        kind: 'meal', time: '12:00', meal: '점심', status: '식사 완료', school: true, ratio: 100,
        name: '밥, 두부조림', protein: 32, kcal: 640, carbs: 90, fat: 0,
    });
    assert.throws(() => schoolLunchEntry('2026-02-30', { name: '밥' }));
    assert.throws(() => schoolLunchEntry(day, { name: '밥', protein: -1 }));
});

test('whole and edited lunch portions contribute once to totals, summaries, and copied records', () => {
    const lunch = schoolLunchEntry(day, { name: '두부조림', protein: 32, kcal: 640 });
    for (const [ratio, protein, kcal] of [[100, 32, 640], [75, 24, 480]]) {
        const entry = { ...lunch, date: day, id: schoolLunchId(day), ratio };
        const report = summarizePeriod([entry], defaultHealthSettings, day, day);
        assert.equal(report.protein.total, protein);
        assert.equal(report.kcal.total, kcal);
        assert.equal(report.skipped, 0);
        const summary = dailySummary(entry);
        assert.ok(summary.includes(ratio + '% 섭취'));
        assert.ok(summary.includes('단백질 ' + protein + 'g'));
        assert.ok(healthCopy([entry], defaultHealthSettings, day, day, ['meal']).includes('기록된 단백질 ' + protein + ' / 120g'));
    }
});

test('missing protein and excluded lunch are distinct from zero protein and skipped lunch', () => {
    const entry = { ...schoolLunchEntry(day, { name: '채소밥', kcal: 500 }), date: day, id: schoolLunchId(day) };
    const report = summarizePeriod([entry], defaultHealthSettings, day, day);
    assert.equal(report.protein.mean, undefined);
    assert.equal(report.protein.count, 0);
    assert.equal(report.kcal.total, 500);
    assert.doesNotMatch(dailySummary(entry), /단백질/);
    const excluded = summarizePeriod([{ ...entry, status: '미기록' }], defaultHealthSettings, day, day);
    assert.equal(excluded.skipped, 0);
    assert.equal(excluded.mealDays, 0);
    assert.equal(excluded.kcal.count, 0);
    assert.equal(summarizePeriod([{ ...entry, status: '결식' }], defaultHealthSettings, day, day).skipped, 1);
});

const sample = {
    MLSV_YMD: '20261224', MMEAL_SC_CODE: '2', MMEAL_SC_NM: '중식',
    DDISH_NM: '[중식]<br/>12곡밥<br />닭볶음탕(국내산) (5.6.13.15.)<BR>우유(2)<br/>김치 9.13.<br>달걀(1개)<br/>새우탕9.<br/>어묵5.6.13.',
    NTR_INFO: '탄수화물(g) : 92.6<br/>단백질(g) : 30.4<br />지방(g) : 15.8<br>칼슘(mg) : 282.57',
    CAL_INFO: '702.8 Kcal',
};

test('uses the requested lunch row only, retaining menu text and portions but removing allergy numbers', () => {
    const lunch = parseSchoolLunch([
        { ...sample, MMEAL_SC_CODE: '1', MMEAL_SC_NM: '조식', DDISH_NM: '죽', NTR_INFO: '단백질(g) : 12' },
        { ...sample, MLSV_YMD: '20261223', DDISH_NM: '다른 날' },
        sample,
        { ...sample, MMEAL_SC_CODE: '3', MMEAL_SC_NM: '석식', DDISH_NM: '면' },
    ], day);
    assert.deepEqual(lunch, {
        name: '12곡밥, 닭볶음탕(국내산), 우유, 김치, 달걀(1개), 새우탕, 어묵', protein: 30.4, kcal: 702.8, carbs: 92.6, fat: 15.8,
    });
    const portion = mealTotals({ ...lunch, kind: 'meal', status: '식사 완료', school: true, ratio: 50 });
    assert.equal(portion.protein, 15.2);
    assert.equal(portion.kcal, 351.4);
});

test('code, meal name and menu marker can each identify lunch when other fields are absent', () => {
    for (const row of [
        { MMEAL_SC_CODE: '2', DDISH_NM: '볶음밥' },
        { MMEAL_SC_NM: '중식', DDISH_NM: '볶음밥' },
        { DDISH_NM: '[중식] 볶음밥' },
    ]) {
        assert.deepEqual(parseSchoolLunch([row], day), { name: '볶음밥' });
    }
});

test('never substitutes unlabelled, conflicting, empty, or off-date meals for lunch', () => {
    for (const row of [
        { DDISH_NM: 'unknown' }, { ...sample, MMEAL_SC_CODE: '3' }, { ...sample, MMEAL_SC_NM: '조식' },
        { ...sample, DDISH_NM: '[조식] 죽<br/>[중식] 밥' }, { ...sample, DDISH_NM: '[석식] 국수' },
        { ...sample, DDISH_NM: ' [중식] <br/>(1.2.)' }, { ...sample, MLSV_YMD: '20261225' }, null,
    ]) {
        assert.equal(parseSchoolLunch([row], day), undefined);
    }
    assert.equal(parseSchoolLunch([], day), undefined);
    assert.equal(parseSchoolLunch([sample], '2026-02-30'), undefined);
});

test('zero remains recorded, optional fields with missing or invalid units stay absent', () => {
    const lunch = parseSchoolLunch([{
        DDISH_NM: '[중식]밥', NTR_INFO: '단백질 ( g ) ： 0.0 g\n탄수화물 : 103.5g\r\n지방(mg) : 2.0',
        CAL_INFO: '1,023.4 KCAL',
    }], day);
    assert.deepEqual(lunch, { name: '밥', protein: 0, carbs: 103.5, kcal: 1023.4 });
    for (const value of ['-1', '', '3.2.1', '1,2', '1000001', '3mg', 'NaN', '7%', '1e5', '2~4']) {
        assert.deepEqual(parseSchoolLunch([{
            DDISH_NM: '[중식]밥', NTR_INFO: '단백질(g) : ' + value + '<br>지방산(g) : 3<br/>탄수화물 : 10', CAL_INFO: '500 kJ',
        }], day), { name: '밥' });
    }
});

test('menu respects the 300-character input limit without breaking UTF-16 pairs or borrowing missing nutrition', () => {
    const lunch = parseSchoolLunch([{ DDISH_NM: '[중식]' + '가'.repeat(298) + '🍚밥' }, sample], day);
    assert.equal(lunch.name, '가'.repeat(298) + '…');
    assert.equal(lunch.protein, undefined);
});
