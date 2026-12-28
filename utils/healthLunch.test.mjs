import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultHealthSettings, readHealthSettings } from './healthLog.ts';
import { offersSchoolLunch, lunchDraft } from './healthLunch.ts';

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
    const school = lunchDraft(meal,true);
    assert.equal(school.school,true);
    assert.equal(lunchDraft(school,false).name,'');
    assert.equal(lunchDraft({...school,meal:'저녁'},true).school,false);
    assert.equal(lunchDraft({...meal,name:'밥'},true).name,'밥');
    assert.equal(lunchDraft({...meal,protein:18},true).school,undefined);
    assert.equal(lunchDraft({...school,ratio:50},false).ratio,50);
});
