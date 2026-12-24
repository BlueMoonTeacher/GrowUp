import assert from 'node:assert/strict';
import test from 'node:test';
import { BEHAVIOR_RECORD_EXAMPLES } from '../constants/behaviorRecordHelper.ts';
import { academicVariants } from '../constants/behaviorAcademicVariants.ts';
import { artsVariants } from '../constants/behaviorArtsVariants.ts';
import { characterVariants } from '../constants/behaviorCharacterVariants.ts';
import { behaviorTopics, getBehaviorRecommendationPages, recommendBehaviorExamples as recommend } from './behaviorRecommendations.ts';

const titles = note => recommend(note).map(({ example }) => example.title);

test('all topic references point to existing examples, including guidance alternatives', () => {
  const available = new Set(BEHAVIOR_RECORD_EXAMPLES.map(example => example.title));
  for (const [label, , usual, support = []] of behaviorTopics) {
    for (const title of [...usual, ...support]) assert.ok(available.has(title), label + ' / ' + title);
  }
});

test('habit descriptions distinguish positive, ordinary and difficult situations', () => {
  for (const [note, first, type] of [
    ['숙제를 미루지 않고 기한 안에 꼬박꼬박 내요', '과제 마무리', 'positive'],
    ['숙제를 제때 못 내요', '제출 기한 챙기기', 'guidance'],
    ['숙제를 미뤄요', '과제 미루기', 'guidance'],
    ['수업 준비물을 늘 스스로 챙겨요', '수업 준비 습관', 'positive'],
    ['준비물을 자주 깜빡해서 시작이 늦어요', '준비물 확인하기', 'guidance'],
    ['설명을 듣다 딴짓해서 놓쳐요', '안내에 집중하기', 'guidance'],
    ['산만해져도 알려 주면 다시 수업에 집중해요', '집중 회복', 'neutral'],
    ['친구 말을 끊지 않고 끝까지 들어요', '상대의 말에 귀 기울이기', 'positive'],
    ['친구 말을 끊고 자주 끼어들어요', '말할 차례 기다리기', 'guidance'],
    ['어려워하는 친구를 도와줌', '친구 돕기', 'positive'],
    ['친구가 발표할 때 경청함', '친구의 발표 경청', 'positive'],
    ['규칙을 잘 안 지킴', '생활 규칙 익히기', 'guidance'],
    ['학업에 흥미가 없어요', '학습 참여 돕기', 'guidance'],
    ['수학 문제를 잘 풀어요', '수학적 문제 해결', 'positive'],
    ['주변 정리정돈이 잘 안 됨', '주변 정리 습관', 'guidance'],
    ['화가 나도 소리 지르지 않고 진정한 뒤 말해요', '화가 날 때 잠시 멈추기', 'positive'],
    ['체육 경기에서 져도 친구를 격려해요', '상대방 존중하기', 'positive'],
    ['쉬는 시간에 친한 친구들과 놀아요', '친한 친구와의 어울림', 'neutral'],
  ]) {
    const hits = recommend(note);
    assert.equal(hits[0]?.example.title, first, note);
    assert.equal(hits[0].example.observationType, type, note);
    if (type !== 'neutral') {
      assert.ok(hits.every(({ example }) => example.observationType !== (type === 'positive' ? 'guidance' : 'positive')), note);
    }
  }
});

test('related qualifiers stay together and ambiguous substrings do not introduce new subjects', () => {
  assert.deepEqual(titles('앞에선 떨지만 준비하면 말해요'), ['발표할 때의 긴장', '발표 참여 망설임']);
  const speaking = recommend('발표할 때 긴장하고 목소리가 작음');
  assert.ok(speaking.every(hit => hit.example.category === '발표와 토의'));
  assert.ok(speaking.some(hit => hit.example.title === '발표할 때 목소리 키우기'));
  assert.ok(speaking.some(hit => hit.example.title === '발표할 때의 긴장'));
  for (const [note, topic] of [
    ['친구랑 떠들어요', '수업 중 대화'],
    ['친구 말을 끊지 않고 끝까지 들어요', '경청'],
    ['자기주도적', '학습 계획'],
  ]) {
    assert.deepEqual([...new Set(recommend(note).map(hit => hit.reason))], [topic], note);
  }
});

test('separate strengths and challenges share the first recommendations without duplicate records', () => {
  for (const [note, expected] of [
    ['집중력이 좋지만 급우들에게 장난이 심함', ['꾸준한 수업 집중', '장난을 멈출 때 알기']],
    ['친구들과 잘 어울리고 발표는 소극적인데 그림 그리는 것을 좋아함', ['다양한 친구와 어울리기', '발표 참여 망설임', '자기 생각을 그림에 담기']],
    ['친구를 잘 도와주고 수업에 적극적이지만 준비물을 자주 잊어요', ['친구 돕기', '자발적인 응답', '준비물 확인하기']],
    ['친구를 잘 도와주고 발표할 때 목소리가 작아요', ['친구 돕기', '발표할 때 목소리 키우기']],
    ['발표를 잘 못하는 편이고 친구들과 잘 어울림', ['발표 참여 망설임', '다양한 친구와 어울리기']],
    ['호기심이 많고 책을 즐겨 읽음', ['배움에 대한 관심', '꾸준한 독서']],
    ['배려, 친구 돕기, 배려, 과제, 체육', ['친구의 기분 살피기', '친구 돕기', '과제 마무리', '신체 활동 즐기기']],
  ]) {
    const hits = recommend(note);
    assert.deepEqual(hits.slice(0, expected.length).map(hit => hit.example.title), expected, note);
    assert.ok(hits.length <= 5);
    assert.equal(new Set(hits.map(hit => hit.example.id)).size, hits.length);
    assert.ok(hits.every(hit => hit.reason && BEHAVIOR_RECORD_EXAMPLES.includes(hit.example)));
  }
});

test('empty, unrelated and expressly negated concerns do not generate unrelated fallback records', () => {
  for (const note of ['', '   ', '...', '평소 학생입니다', '간식으로 딸기를 좋아합니다', 'xyzzy', '친구와 싸우지 않음', '수업 중 떠들지 않음', '친구랑 장난을 치지 않음']) {
    assert.deepEqual(recommend(note), [], note);
    assert.deepEqual(getBehaviorRecommendationPages(note, []), { pages: [], excludedCount: 0 });
  }
});

test('every observation has distinct alternative wording in its own subject area', () => {
  const variants = { '학업': academicVariants, '예체능': artsVariants, '인성': characterVariants };
  const seen = new Set();
  for (const [area, entries] of Object.entries(variants)) {
    const originals = BEHAVIOR_RECORD_EXAMPLES.filter(example => example.area === area);
    assert.deepEqual(new Set(Object.keys(entries)), new Set(originals.map(example => example.title)));
    for (const { title, content } of originals) {
      assert.ok(entries[title].length > 0, title);
      for (const sentence of [content, ...entries[title]]) {
        assert.match(sentence, /^.+\.$/u, title);
        const key = sentence.normalize('NFKC').replace(/[\s\p{P}\p{Cf}]/gu, '');
        assert.ok(key && !seen.has(key), sentence);
        seen.add(key);
      }
    }
  }
});

test('more examples for the same note keep the topic and direction, even for a single match', () => {
  for (const note of ['친구를 잘 도와줌', '발표할 때 목소리가 작아요', '준비물을 자주 잊어요', '노래를 좋아함', '규칙을 잘 안 지킴']) {
    const { pages, excludedCount } = getBehaviorRecommendationPages(note, []);
    assert.equal(excludedCount, 0);
    assert.deepEqual(pages[0], recommend(note));
    assert.ok(pages.length >= 3, note);
    const describe = page => page.map(({ reason, example }) => [reason, example.title, example.observationType]);
    for (const page of pages) assert.deepEqual(describe(page), describe(pages[0]));
    const all = pages.flat();
    assert.equal(new Set(all.map(hit => hit.example.id)).size, all.length);
    assert.equal(new Set(all.map(hit => hit.example.content)).size, all.length);
  }
});

test('mixed topics continue beyond the first five and never repeat within or between pages', () => {
  const note = '친구 돕기, 발표, 배려, 친구 돕기, 준비물을 자주 잊어요, 체육, 호기심이 많음';
  const { pages } = getBehaviorRecommendationPages(note, []);
  assert.equal(pages[0].length, 5);
  assert.deepEqual(pages[0], recommend(note));
  assert.ok(pages.slice(1).flat().some(hit => hit.reason === '질문과 탐구'));
  for (const page of pages) {
    assert.ok(page.length > 0 && page.length <= 5);
    assert.equal(new Set(page.map(hit => hit.example.title)).size, page.length);
  }
  const all = pages.flat().map(hit => hit.example.content);
  assert.equal(new Set(all).size, all.length);
  const saved = pages[0].map(hit => hit.example);
  const remaining = getBehaviorRecommendationPages(note, saved);
  assert.equal(remaining.excludedCount, 5);
  assert.equal(remaining.pages[0].length, 5);
  assert.deepEqual(new Set(remaining.pages.flat().map(hit => hit.example.content)), new Set(all.slice(5)));
});

test('only this student’s registered sentences are excluded, including variants and multi-sentence records', () => {
  const note = '친구를 자주 도와줌';
  const original = getBehaviorRecommendationPages(note, []);
  const [first, second, third] = original.pages;
  const saved = [first[0], second[0], third[2]].map(hit => hit.example.content);
  const records = [
    { date: '2024-01-05', period: '1', content: saved[0].replaceAll(' ', '\n  ').replace('.', '') },
    { date: '2025-02-09', period: '2', content: '추가 관찰 내용. ' + saved[1] + '\n' + saved[2].replace('.', '！') },
    { content: saved[0] },
    { content: '다른 문장임.', followUp: first[1].example.content },
  ];
  const { pages, excludedCount } = getBehaviorRecommendationPages(note, records);
  assert.equal(excludedCount, saved.length);
  const expected = original.pages.flat().filter(hit => !saved.includes(hit.example.content));
  assert.deepEqual(new Set(pages.flat().map(hit => hit.example.id)), new Set(expected.map(hit => hit.example.id)));
  assert.deepEqual(getBehaviorRecommendationPages(note, []), original);
  const exhausted = getBehaviorRecommendationPages(note, original.pages.flat().map(hit => hit.example));
  assert.deepEqual(exhausted, { pages: [], excludedCount: original.pages.flat().length });
});
