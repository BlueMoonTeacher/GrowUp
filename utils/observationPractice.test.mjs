import test from 'node:test';
import assert from 'node:assert/strict';
import { clause } from './commentComposer.ts';
import { observationPractice } from './observationPractice.ts';

test('circle practice stays within the specified measurement', () => {
    const both = observationPractice('수학', '원주와 원의 넓이 구하기');
    assert.ok(both.includes('원주와 원의 넓이를 구할 때는 지름과 반지름을 구분하는 연습이 필요함.'));
    for (const topic of ['원주 구하기', '원의 둘레 재기', '원주율의 의미']) {
        const lines = observationPractice('수학', topic);
        assert.ok(lines.length >= 2);
        assert.doesNotMatch(lines.join(' '), /넓이/);
    }
    assert.doesNotMatch(observationPractice('수학', '원의 넓이 구하기').join(' '), /원주|둘레/);
});

test('division matches the named operation and symbolic operands without confusing decimals and fractions', () => {
    for (const topic of ['분수의 나눗셈', '(분수) ÷ (자연수)', '（자연수）÷（분수）', '분수÷분수',
        '분수를 자연수로 나누는 계산 원리', '1/2 ÷ 3', '2 ÷ ½']) {
        const lines = observationPractice('수학과', topic);
        assert.ok(lines.length >= 2);
        for (const line of lines) assert.match(line, /분수의 나눗셈/);
    }
    for (const topic of ['소수의 나눗셈', '소수 ÷ 자연수', '(소수)÷(소수)', '2.5 ÷ 5', '6 ÷ 0.3']) {
        const lines = observationPractice('수학', topic);
        assert.ok(lines.length >= 2);
        for (const line of lines) assert.match(line, /소수의 나눗셈/);
    }
});

test('Korean word and expression topics remain separate unless both are in the plan', () => {
    for (const s of observationPractice('국어', '고유어와 관용표현의 뜻 알기')) {
        assert.match(s, /고유어/);
        assert.match(s, /관용 표현/);
    }
    assert.doesNotMatch(observationPractice('국어', '관용어의 뜻').join(' '), /고유어/);
    assert.doesNotMatch(observationPractice('국어', '고유어의 의미').join(' '), /관용/);
});

test('specific topics offer varied single-sentence practice goals, with no claims about the learner', () => {
    const topics = {
        수학: ['원주와 원의 넓이', '원주', '원주율', '원의 넓이', '분수의 나눗셈', '소수의 나눗셈',
            '비와 비율', '백분율', '비례식', '쌓기나무', '직육면체의 부피'],
        국어: ['면담 질문 준비', '고유어와 관용 표현', '고유어', '관용구', '논설문 쓰기', '글 고쳐 쓰기',
            '경험을 담은 글쓰기', '내용 요약하기', '토의하기'],
        과학: ['전기 회로 꾸미기'], 사회: ['지도 읽기'], 영어: ['영어로 자기소개하기'],
    };
    for (const [subject, list] of Object.entries(topics)) {
        for (const topic of list) {
            const lines = observationPractice(subject, topic);
            assert.ok(lines.length === 2 || lines.length === 3, topic);
            assert.equal(new Set(lines).size, lines.length);
            assert.ok(new Set(lines.map(line => line.slice(-3))).size > 1, topic);
            for (const line of lines) {
                assert.equal(clause(line) + '.', line);
                assert.match(line, /(?:필요함|단계임|과제임)\.$/);
                assert.doesNotMatch(line, /학생|도움|교사|성격|노력|태도|장애|부족|어려움|미흡|우수|향상|수 있/);
            }
        }
    }
});

test('unrelated, ambiguous and unsupported requests are left for the caller', () => {
    for (const topic of ['', '수와 연산', '분수 모형을 같은 크기로 나누기', '분수의 곱셈과 자연수의 나눗셈',
        '분수와 소수의 나눗셈', '비교하기', '원기둥의 겉넓이', '공원의 넓이', '원주민', '분수 ÷ 소수']) {
        assert.deepEqual(observationPractice('수학', topic), []);
    }
    for (const topic of ['한글 쓰기', '받아쓰기', '낱말 쓰기', '국어 활동', '개별 기준']) {
        assert.deepEqual(observationPractice('국어', topic), []);
    }
    assert.deepEqual(observationPractice('국어', '원주와 원의 넓이'), []);
    assert.deepEqual(observationPractice('수학', '글쓰기'), []);
    assert.deepEqual(observationPractice('기타', '면담'), []);
});
