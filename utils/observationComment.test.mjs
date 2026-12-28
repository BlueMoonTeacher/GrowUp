import assert from 'node:assert/strict';
import test from 'node:test';
import { appendObservation, observationEvidence, suggestObservation } from './observationComment.ts';
import { emptyPreview, makeCandidates, previewRows } from './commentPreview.ts';

const students = [{id:'s'}, {id:'other'}];
const items = ['원주', '분수', '비율', '그래프', '평균', '넓이', '둘레'].map((id,i) => ({
    id, subject:'수학', semester:'2', domain:i === 1 ? '수와 연산' : '측정', evaluationElement:id,
    criteria:{ high:id + '의 뜻을 설명함.', low:'안내된 절차에 따라 ' + id + ' 문제를 해결할 수 있음.' },
}));
const scores = Object.fromEntries(items.map((a,i) => [a.id, {
    s: {level:['low','low','middle','high','high','none','low'][i]}, other:{level:'high'},
}]));
items[6].isExcluded = true;

test('the observation default uses included graded assessments before ranking or combining', () => {
    const evidence = list => observationEvidence(list, scores, 's');
    const included = items.slice(0,4);
    assert.equal(suggestObservation(evidence(included)),true);
    assert.equal(suggestObservation(evidence(items)),false);
    assert.equal(suggestObservation(evidence([items[0], items[0], items[5], items[6]])),false);
    assert.equal(suggestObservation(evidence([items[0], items[1], items[5], items[6], {id:'missing'}])),true);
    assert.equal(suggestObservation(observationEvidence(items,scores,'other')),false);
    assert.equal(suggestObservation(evidence([])),false);
});

const available = items.slice(0,2);
const preview = state => previewRows(makeCandidates(available, students, scores, {}, 'normal', state.seed), [], 2, state);
test('no level, sample, support or whole-task claim is inserted until the teacher confirms a specific action', () => {
    const state = {...emptyPreview(), checked:{s:true}};
    const [s, other] = preview(state);
    assert.equal(s.observation.enabled,true);
    assert.equal(s.comment,'');
    assert.deepEqual(s.lines,[]);
    assert.equal(s.ready,false);
    assert.equal(s.selected,false);
    assert.equal(other.observation.enabled,false);
    assert.equal(other.selected,true);
    const [withoutRubric] = previewRows(makeCandidates(available.map(a=>({...a,criteria:{}})),
        students,scores,{},'normal',0),[],2,state);
    assert.equal(withoutRubric.evidence.length,2);
    assert.equal(withoutRubric.observation.enabled,true);
    assert.equal(withoutRubric.ready,false);
});

test('observations remain separate from general comments and survive a reroll exactly as confirmed', () => {
    const action = '원 그림에서 둘레를 손가락으로 따라 짚음.';
    const first = appendObservation('',action,'교사와 함께');
    assert.equal(first, '교사와 함께 ' + action);
    assert.equal(appendObservation(first,action),first);
    const draft = appendObservation(first,'분수 모형을 같은 크기로 나누어 봄.');
    const state = {...emptyPreview(), observations:{s:{enabled:true,text:draft}}};
    for (const seed of [0,1,2]) {
        const [s, other] = preview({...state,seed});
        assert.equal(s.comment,first+' 분수 모형을 같은 크기로 나누어 봄.');
        assert.equal(s.selected,true);
        assert.equal(s.short,false);
        assert.ok(!other.comment.includes(first));
    }
    assert.equal(preview({...state,checked:{s:false}})[0].selected,false);
    assert.equal(preview({...state,observations:{s:{enabled:true,text:'  '}}})[0].selected,false);
    const [regular] = preview({...state, observations:{s:{enabled:false,text:draft}}});
    assert.ok(regular.comment.includes('안내된 절차에 따라'));
    assert.equal(regular.review,true);
    assert.equal(regular.selected,false);
    const manual = preview({...state,observations:{other:{enabled:true,text:draft}}})[1];
    assert.equal(manual.comment,draft);
});
