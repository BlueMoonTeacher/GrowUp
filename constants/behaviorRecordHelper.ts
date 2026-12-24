import type { BehaviorObservationType } from '../types';
import { artsExamples } from './behaviorArtsExamples.ts';
import { communityExamples } from './behaviorCommunityExamples.ts';
import { dailyExamples } from './behaviorDailyExamples.ts';
import { digitalExamples } from './behaviorDigitalExamples.ts';
import { learningExamples } from './behaviorLearningExamples.ts';

const sceneContexts = {
  '수업': '수업 중',
  '개별 학습': '개별 학습 중',
  '모둠 활동': '모둠 활동 중',
  '발표와 토의': '발표 및 토의 시간에',
  '독서': '독서 활동 중',
  '음악 활동': '음악 활동 중',
  '미술 활동': '미술 활동 중',
  '체육 활동': '체육 활동 중',
  '예술 활동': '예술 활동 중',
  '일상생활': '평소 학교생활에서',
  '쉬는 시간': '쉬는 시간에',
  '학급 활동': '학급 활동 중',
  '생활지도': '생활지도 중',
  '온라인': '온라인 활동 중',
};

type Scene = keyof typeof sceneContexts;

export interface BehaviorExampleSection {
  category: string;
  rows: [
    observationType: BehaviorObservationType, scene: Scene, title: string,
    traits: string[], content: string, followUp: string,
  ][];
}

const sectionsByArea = {
  '학업': [...learningExamples, ...digitalExamples],
  '예체능': artsExamples,
  '인성': [...communityExamples, ...dailyExamples],
};
export type BehaviorArea = keyof typeof sectionsByArea;
export const BEHAVIOR_HELPER_AREAS = Object.keys(sectionsByArea) as BehaviorArea[];

export function categoriesForArea(area: BehaviorArea) {
  return sectionsByArea[area].map(section => section.category);
}

export interface BehaviorRecordExample {
  id: string;
  area: BehaviorArea;
  category: string;
  scene: Scene;
  title: string;
  observationType: BehaviorObservationType;
  traits: string[];
  context: string;
  otherContexts?: string[];
  content: string;
  followUp: string;
}

// A general classroom observation can also be found by a subject the teacher explicitly searches for.
const subjectContexts = ['국어 수업 중', '수학 수업 중', '사회 수업 중', '과학 수업 중'];

function interleave<T>(groups: T[][]): T[] {
  const result: T[] = [];
  const length = Math.max(...groups.map(group => group.length));
  for (let i = 0; i < length; i++) {
    for (const group of groups) if (i < group.length) result.push(group[i]);
  }
  return result;
}

// Rotate through areas and subcategories before showing a second example of the same kind.
const sections = interleave(BEHAVIOR_HELPER_AREAS.map(area =>
  sectionsByArea[area].map(section => ({ area, ...section }))
));
export const BEHAVIOR_HELPER_CATEGORIES = sections.map(section => section.category);
export const BEHAVIOR_RECORD_EXAMPLES: BehaviorRecordExample[] = interleave(
  sections.map(({ area, category, rows }) =>
    rows.map(([observationType, scene, title, traits, content, followUp]) => ({
      area, category, scene, title, observationType, traits, content, followUp,
      context: sceneContexts[scene],
      otherContexts: category === '수업 태도' && scene === '수업' ? subjectContexts : undefined,
    }))
  )
).map((example, index) => ({ ...example, id: `behavior-helper-${index + 1}` }));

export const BEHAVIOR_HELPER_SCENES = (Object.keys(sceneContexts) as Scene[])
  .filter(scene => BEHAVIOR_RECORD_EXAMPLES.some(example => example.scene === scene));

const traitGroupSignals = {
  '참여/집중': ['참여', '집중', '수업 태도', '끝까지', '끈기', '적극성', '연습'],
  '과제': ['과제', '제출', '완성', '마무리', '오답', '준비물'],
  '탐구/창의성': ['탐구', '호기심', '창의', '관찰력', '추리', '문제 해결', '상상', '추론', '사고력'],
  '정보 활용': ['정보 활용', '정보 검색', '정보 탐색', '자료 조사', '자료 해석', '출처', '비판적 사고'],
  '표현': ['표현', '발표', '말하기', '문장', '언어', '의사소통', '질문', '소감', '목소리', '쓰기', '토의'],
  '예술 감각': ['음악', '미술', '감상', '리듬', '색감', '조형', '예술'],
  '운동 능력': ['체육', '운동', '신체', '균형', '체력'],
  '경청/공감': ['경청', '공감', '배려', '듣기', '존중', '응원', '친절'],
  '관계': ['관계', '친구', '갈등', '화해', '놀이', '협력', '조율', '또래'],
  '공동체 의식': ['공동체', '학급', '공용', '책임감', '모둠', '역할', '봉사', '나눔', '협력'],
  '리더십': ['리더십', '의견 수렴', '의견 조율'],
  '규칙': ['규칙', '안전', '차례', '예절', '질서', '약속', '위생'],
  '감정': ['감정', '정서', '회복탄력성', '안정감', '자신감', '자존감', '불안', '속상', '긴장'],
  '자기관리': ['자기', '준비', '정리', '시간 관리', '습관', '계획', '성실', '노력', '성장'],
};

export const BEHAVIOR_HELPER_TRAIT_GROUPS = Object.keys(traitGroupSignals) as (keyof typeof traitGroupSignals)[];

export function getBehaviorExampleTraitGroups(example: BehaviorRecordExample): string[] {
  const searchable = [example.category, example.title, ...example.traits].join(' ');
  return BEHAVIOR_HELPER_TRAIT_GROUPS.filter(group =>
    traitGroupSignals[group].some(signal => searchable.includes(signal))
  );
}
