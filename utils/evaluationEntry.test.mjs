import assert from 'node:assert/strict';
import test from 'node:test';
import { entryOptions } from './evaluationEntry.ts';

const plan = (domain, evaluationElement, timing, subject = '국어') =>
    ({ domain, evaluationElement, timing, subject });

test('entry orders domains by their first assessment and topics by month and week', () => {
    const plans = [
        plan('문법', '문장 고치기', '5월'),
        plan('쓰기', '글 다듬기', '4월 4주'),
        plan('', '발표하기', '수시'),
        plan('쓰기', '주제 정하기', '3~7월'),
        plan('쓰기', '자료 찾기', '4월 2주차'),
        plan('수와 연산', '곱셈', '3월', '수학'),
    ];
    const { domains, currentDomain, topics } = entryOptions(plans, '국어');
    assert.deepEqual(domains, ['쓰기', '문법', '영역 없음']);
    assert.equal(currentDomain, '쓰기');
    assert.deepEqual(topics.map(a => a.evaluationElement), ['주제 정하기', '자료 찾기', '글 다듬기']);
    assert.equal(entryOptions(plans, '국어', '영역 없음').topics[0], plans[2]);
    assert.deepEqual(entryOptions([], '국어').topics, []);
});

test('entry keeps winter months after December and undated topics last', () => {
    const plans = ['수시', '2월', '1월', '12월', '10월', '9월', ''].map(t => plan('읽기', t, t));
    const { topics } = entryOptions(plans, '국어');
    assert.deepEqual(topics.map(a => a.timing), ['9월', '10월', '12월', '1월', '2월', '', '수시']);
});
