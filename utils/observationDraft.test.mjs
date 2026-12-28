import test from 'node:test';
import assert from 'node:assert/strict';
import {observationDrafts} from './observationDraft.ts';
import {createReviewDraft, hasUnsavedEdit, replaceDraft} from './observationReview.ts';

function item(id, evaluationElement, low, subject='수학') {
    return {id, subject, domain: id, evaluationElement, criteria: {low, middle: '풀이의 일부를 말로 설명함.', high: '여러 가지 방법으로 풀이 과정을 설명함.'}};
}
const circle = item('circle', '원주와 원의 넓이 구하기', '안내된 절차에 따라 원주와 원의 넓이를 구할 수 있음.');
const fraction = item('fraction', '분수의 나눗셈 계산하기', '안내된 절차에 따라 간단한 (분수)÷(자연수)의 계산을 할 수 있음.');
const low = [circle, fraction].map(item => ({item,level:'low'}));
const candidate = {student:{id:'a'}, original:'기존 평어 문장임.', evidence:low, lowCount:2};

test('generate two concrete learning goals without inventing help, observed actions or full-task mastery', () => {
    const options = observationDrafts(low);
    assert.ok(options.length > 1);
    assert.equal(options.length, new Set(options.map(o => o.text)).size);
    assert.ok(options[0].text.startsWith('원주와 원의 넓이를 구하는 방법을 익히는 단계임.'));
    assert.ok(!options[1].text.startsWith('원주'));
    for (const {text,sources} of options) {
        assert.match(text,/원주/);
        assert.match(text,/분수의 나눗셈/);
        assert.doesNotMatch(text,/수 있음|안내된|손가락|따라 짚음|모형을|교사|노력요함|특수교육|부진/);
        assert.equal(new Set(text.split('. ').map(s=>s.replace(/\.$/,'').slice(-2))).size,2);
        assert.deepEqual(new Set(sources),new Set(low));
    }
    assert.deepEqual(observationDrafts(low,1)[0],options[1]);
});

test('mixed scores include the strongest actual rubric and a low-rated task, keeping assistance and partial scope', () => {
    const other = item('other','자료 살펴보기','');
    other.criteria.high = '힌트를 참고하여 표의 내용을 설명할 수 있음.';
    const high = {item:other,level:'high'}, middle = {item:{...other,id:'second'},level:'middle'};
    for(const draft of observationDrafts([...low, middle, high])) {
        assert.ok(draft.text.startsWith(other.criteria.high));
        assert.equal(draft.sources[0],high);
        assert.equal(draft.sources[1].level,'low');
    }
    assert.ok(observationDrafts([...low,middle])[0].text.startsWith(other.criteria.middle));
    const limited = {item:item('partial','물체의 길이 재기','교사의 도움을 받아 눈금의 일부를 읽음.'),level:'low'};
    assert.ok(observationDrafts([...low, limited])[0].text.startsWith(limited.item.criteria.low));
});

test('task-only fallback uses particles, retains nominal statements, and skips bare labels or unusable evidence', () => {
    const music = ['바른 자세로 노래 부르기','악기의 종류 알아보기'].map((name,i)=>({item:item(String(i),name,'노력요함','음악'),level:'low'}));
    const draft = observationDrafts(music)[0].text;
    assert.match(draft,/노래를 부르는/);
    assert.match(draft,/악기의 종류를/);
    assert.doesNotMatch(draft,/아는 방법|익히는 방법을 익히는/);
    assert.deepEqual(observationDrafts([{item:{id:'q'},level:'low'}, {item:item('b','노력요함','미실시'),level:'low'}]),[]);
    assert.deepEqual(observationDrafts(low.map(r=>({...r,item:{...r.item,isExcluded:true}}))),[]);
    assert.equal(createReviewDraft({...candidate,evidence:[]},0).draft,'');
    const repeated = observationDrafts([low[0],{item:{...circle,id:'c'},level:'low'}]);
    for(const d of repeated) assert.equal(d.sources.length,1);
    assert.match(observationDrafts([{item:{...fraction,evaluationElement:''},level:'low'}])[0].text,/분수의 나눗셈/);
});

test('all proposals start editable and unselected without dirtying or reusing the original', () => {
    const [first,second] = [candidate,candidate].map(createReviewDraft);
    assert.notEqual(first.draft,second.draft);
    assert.ok(first.draft);
    assert.equal(first.checked,false);
    assert.equal(hasUnsavedEdit(first),false);
    const same = createReviewDraft({...candidate,original:first.draft},0);
    assert.notEqual(same.draft,same.original);
    assert.equal(hasUnsavedEdit(replaceDraft(first,'original')),false);
    assert.equal(replaceDraft(replaceDraft(first,'original'),'undo').draft,first.draft);
    assert.equal(candidate.original,'기존 평어 문장임.');
});

test('rerolls protect teacher edits, clear approval of changed text and keep conflicts read-only', () => {
    const manual = {...createReviewDraft(candidate,0),draft:'직접 관찰한 행동을 기록함.',checked:true};
    const rerolled = replaceDraft(replaceDraft(manual,'next'),'next');
    assert.equal(rerolled.checked,false);
    assert.ok(hasUnsavedEdit(rerolled));
    assert.equal(replaceDraft(rerolled,'undo').draft,manual.draft);
    assert.equal(replaceDraft(rerolled,'undo').checked,true);
    const conflict = {...rerolled,conflict:true};
    assert.equal(replaceDraft(conflict,'next'),conflict);
});
