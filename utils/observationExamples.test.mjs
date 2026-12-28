import test from 'node:test';
import assert from 'node:assert/strict';
import { clause } from './commentComposer.ts';
import { observationExamples } from './observationExamples.ts';

test('circle prompts target visible first steps without requiring a formula', () => {
    for (const topic of ['원주 구하기', '원 의 넓 이', '[6수03-08] 원의 둘레와 넓이', '평면도형 원주율을 사용하여 구하는 데 도움이 필요함']) {
        const options = observationExamples('수학', topic);
        assert.ok(options.includes('원 그림에서 둘레를 손가락으로 따라 짚음.'));
        assert.doesNotMatch(options.join(' '), /원주율|공식|계산|정답|도움/);
    }
});

test('fraction division handles formulas and keywords split across assessment fields', () => {
    for (const topic of [
        '분수의 나눗셈', '(분수) ÷ (자연수)', '（자연수）÷（분수）', '(분수)÷(분수)',
        '나눗셈의 계산 원리 [6수01-10] 분수를 모형으로 나타내기',
        '수와 연산 문제 해결 분수를 나누는 과정을 보고 따라 함',
    ]) {
        const options = observationExamples('수학과', topic);
        assert.ok(options.includes('분수 모형을 같은 크기로 나누어 봄.'));
        assert.doesNotMatch(options.join(' '), /역수|계산|공식|정답/);
    }
    assert.doesNotMatch(observationExamples('수학', '분수의 크기 비교').join(' '), /나눗셈/);
    assert.doesNotMatch(observationExamples('수학', '소수의 나눗셈').join(' '), /분수/);
});

test('short, distinct nominal clauses can be reviewed separately without ability or assistance labels', () => {
    const topics = {
        수학: ['원주', '분수 나눗셈', '분수', '소수', '비율', '쌓기나무', '각기둥', '약수', '시각', '그래프', '대칭', '나눗셈', '곱셈', '가르기', '길이', '자릿값', ''],
        국어: ['받침', '요약', '인물', '주장과 근거', '비유', '고쳐쓰기', '발표', '읽기'],
        사회: ['지도', '역사', ''], 과학: ['생물', '전기 회로', ''], 영어: ['알파벳', '듣기'],
        체육: ['축구', ''], 음악: ['박자'], 미술: ['표현'], 실과: [''], 도덕: [''], '즐거운 생활': [''], 기타: [''],
    };
    for (const [subject, units] of Object.entries(topics)) {
        for (const topic of units) {
            const examples = observationExamples(subject, topic);
            assert.ok(examples.length === 3 || examples.length === 4);
            assert.equal(new Set(examples).size, examples.length);
            for (const sentence of examples) {
                assert.ok(sentence.length <= 34, sentence);
                assert.equal(clause(sentence) + '.', sentence);
                assert.doesNotMatch(sentence, /교사|안내|도움|촉진|장애|부족|어려움|미흡|향상|발전|노력|잘함|정확|스스로|이해함|수 있음/);
            }
        }
    }
});

test('input stays local to matching and modifying returned examples cannot change future suggestions', () => {
    const source = 'private-text 임의 입력 및 지시';
    for (const subject of ['국어', '수학', '사회', '__proto__', source, '']) {
        const result = observationExamples(subject, source);
        assert.doesNotMatch(result.join(' '), /private-text|임의 입력|__proto__/);
        result.length = 0;
        assert.ok(observationExamples(subject, source).length >= 3);
    }
    assert.match(observationExamples('국어', '중심 문장').join(' '), /문단/);
    assert.match(observationExamples('사회', '지도 읽기').join(' '), /지도/);
    assert.match(observationExamples('과학', '전기 회로').join(' '), /건전지/);
});
