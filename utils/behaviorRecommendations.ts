import { BEHAVIOR_RECORD_EXAMPLES, type BehaviorRecordExample } from '../constants/behaviorRecordHelper.ts';
import { academicVariants } from '../constants/behaviorAcademicVariants.ts';
import { artsVariants } from '../constants/behaviorArtsVariants.ts';
import { characterVariants } from '../constants/behaviorCharacterVariants.ts';
import type { BehaviorRecord } from '../types';

export interface BehaviorRecommendation {
  example: BehaviorRecordExample;
  reason: string;
}

// Link everyday teacher wording to reviewed observations, including cases where
// the title suggests a goal but the actual observation describes a difficulty.
type Topic = [label: string, pattern: RegExp, typical: string[], difficulty?: string[]];
export const behaviorTopics: Topic[] = [
  ['준비물', /준비물|학용품|교과서.*챙|준비를?잘/, ['수업 준비 습관', '자기 물건 챙기기'], ['준비물 확인하기', '학습 준비 습관']],
  ['과제 제출', /숙제|과제|미제출|제출기한/, ['과제 마무리', '꾸준한 과제 제출', '제출 전 검토'], ['제출 기한 챙기기', '과제 제출 확인', '과제 미루기']],
  ['수업 집중', /집중|산만|딴짓|딴생각|한눈|주의력|주의가?흐트러|설명.*놓/, ['꾸준한 수업 집중', '설명 경청'], ['안내에 집중하기', '참여 이어 가기']],
  ['수업 중 대화', /떠들|떠드|떠듦|잡담|사담|수업.*수다/, ['수업 중 사담 줄이기', '안내에 집중하기']],
  ['장난', /장난/, ['장난을 멈출 때 알기']],
  ['친구 존중', /괴롭히|괴롭힘|놀리|별명.*부르/, ['상대의 불편함 살피기', '장난을 멈출 때 알기']],
  ['시간 약속', /지각|등교.*늦|시간.*늦/, ['시간 약속 지키기', '다음 활동 준비하기']],
  ['밝은 태도', /밝고|밝은|활발|명랑|긍정적|활기/, ['밝고 활기찬 태도', '먼저 다가가기']],
  ['문제 해결', /문제.{0,5}(?:해결|풀이|풀)|수학|계산|수리력/, ['다양한 해결 방법', '배운 원리의 활용'], ['복잡한 문제 나누기', '문제의 뜻 파악하기']],
  ['학업', /학업|학습에.*(?:흥미|관심)|성취도|공부를?잘|이해력|이해가?빠|공부.*흥미/, ['학습 내용 이해', '배운 내용 연결', '배운 원리의 활용'], ['학습 참여 돕기', '활동 시작 돕기']],
  ['수업 참여', /수업.*(?:태도|적극|참여|열심|소극)|손을?들|학습태도/, ['자발적인 응답', '고르게 참여하기', '꾸준한 수업 집중'], ['조용한 수업 참여', '차분한 참여']],
  ['경청', /경청|(?:친구|상대|다른사람|선생님|교사|설명|의견|이야기|말을).*(?:듣|(?<!떠|힘|만)들어|들음|귀를?기울|끊)|끼어들|말을?가로/, ['상대의 말에 귀 기울이기', '듣고 있다는 표시', '친구의 발표 경청'], ['말할 차례 기다리기']],
  ['발표', /발표|사람들?앞|앞에선|앞에서말|손을?들/, ['자발적인 발표', '분명한 의사 전달', '자발적인 응답'], ['발표 참여 망설임', '발표할 때의 긴장']],
  ['질문과 탐구', /호기심|질문|궁금|탐구|왜그런/, ['배움에 대한 관심', '까닭을 묻는 태도', '관심 주제 더 알아보기']],
  ['학습 계획', /자기주도|스스로공부|계획|공부습관|복습|학습습관/, ['할 일 정하기', '꾸준한 복습', '공부 시간 조절'], ['도움을 받아 계획하기', '공부 흐름 되찾기']],
  ['독서', /독서|책을?.{0,5}읽|책을?좋아|도서관/, ['꾸준한 독서', '인상 깊은 내용 나누기', '읽고 짧게 기록하기'], ['꼼꼼하게 읽기']],
  ['글쓰기', /글쓰|글을?쓰|작문|글짓기|글로표현/, ['생각을 글로 표현하기', '글의 흐름 정리', '스스로 글 다듬기'], ['글쓰기 시작 돕기', '문장으로 생각 옮기기']],
  ['끈기', /끈기|포기|끝까지(?:하|해|마치|완성|노력|시도|풀|도전)|꾸준히노력|인내/, ['배움에 대한 끈기', '끈기 있는 재시도', '실수 후 다시 시도하기'], ['어려운 부분에 도전', '좌절감 다루기']],
  ['성실함과 책임감', /성실|책임|맡은|자기몫|자신의역할|역할을?잘/, ['맡은 일 꾸준히 하기', '맡은 일 스스로 점검', '약속한 때에 마치기'], ['맡은 일 잊지 않기', '자기 몫 끝까지 해내기']],
  ['친구 돕기', /도와|도우|돕|도움을?(?:주|줌|건네)|잘도움|거들/, ['친구 돕기', '필요한 도움 묻기', '도움 요청에 응하기']],
  ['배려와 공감', /배려|친절|다정|양보|공감|마음이따뜻|위로/, ['친구의 기분 살피기', '사려 깊은 말과 행동', '필요한 도움 묻기'], ['마음을 먼저 헤아리기']],
  ['교우 관계', /어울리|어울려|어울림|사교|친화|교우|(?:친구|급우|또래).*(?:관계|사이가|사귀|잘지|두루|많|친하|원만|놀아|놀이)|먼저말을?걸/, ['다양한 친구와 어울리기', '먼저 다가가기', '친한 친구와의 어울림'], ['새로운 관계에 익숙해지기', '놀이에 합류하기']],
  ['갈등 해결', /갈등|다툼|다투|다퉈|싸움|싸워|싸우|말다툼|화해|오해/, ['오해를 대화로 풀기', '화해 후 다시 어울리기', '의견 차이 좁히기'], ['친구와 의견 충돌', '다툼의 양쪽 이야기 듣기']],
  ['협력', /협동|협력|모둠|조별|팀워크|의견.*조율/, ['모두의 의견 듣기', '부담을 나누는 역할 분담', '함께 결과 살피기'], ['함께할 일 찾기', '결정 전 의견 묻기']],
  ['주도성과 리더십', /리더|이끌|앞장|솔선|(?<!자기)주도적|봉사/, ['필요한 일 찾아 나서기', '활동 순서 이끌기', '자발적인 봉사']],
  ['감정 조절', /감정|화가|화를|짜증|울음|흥분|속상|진정|분노/, ['화가 날 때 잠시 멈추기', '나에게 맞는 진정 방법', '기분을 말로 표현하기'], ['화가 날 때 목소리 조절하기', '좌절감 다루기', '들뜬 마음 가라앉히기']],
  ['생활 규칙', /규칙|질서|약속.*지[키켜]|규율/, ['생활 규칙 실천', '질서 있게 기다리기'], ['생활 규칙 익히기']],
  ['정리 습관', /정리정돈|정돈|뒷정리|물건|사물함|책상|청소|정리를?잘/, ['사용한 물건 제자리에 놓기', '공동 공간 정돈', '자기 물건 챙기기'], ['물건 보관 습관', '안내에 따른 정리 정돈', '마무리까지 책임지기']],
  ['말과 예절', /인사|예의|예절|공손|말씨|말투/, ['먼저 인사하기', '상황에 맞는 말씨', '고마움 전하기'], ['인사 습관 기르기']],
  ['차분한 태도', /차분|조용|말수가?적|내성적|낯가림|수줍/, ['조용한 수업 참여', '차분한 참여', '새로운 관계에 익숙해지기']],
  ['자신감', /자신감|자존감|도전/, ['새로운 일에 도전하기', '자신의 발전 알아보기', '자신의 장점 살리기'], ['스스로 해낸 일 돌아보기', '부담을 덜고 시작하기']],
  ['음악', /음악|노래|리듬|가창|박자|악기|연주|피아노/, ['가락을 따라 노래하기', '박자에 맞춘 움직임', '리듬 듣고 표현하기'], ['노래에 자신감 갖기', '노래의 빠르기 맞추기']],
  ['미술', /그림|그리기|미술|만들기|그리는|색칠/, ['자기 생각을 그림에 담기', '미술 활동에 몰입하기', '특징을 살려 그리기'], ['부담 없이 그림 시작하기', '자신의 표현 존중하기']],
  ['체육', /체육|운동|축구|농구|달리기|신체활동|경기|스포츠|공놀이/, ['신체 활동 즐기기', '꾸준한 체력 기르기', '규칙에 따른 경기 참여'], ['낯선 동작 시도하기', '도움받아 자세 익히기']],
];

const byTitle = new Map(BEHAVIOR_RECORD_EXAMPLES.map(example => [example.title, example]));
const variants = { ...academicVariants, ...artsVariants, ...characterVariants };
const pageSize = 5;
const compact = (s: string) => s.toLowerCase().replace(/\s+/g, '');
const index = BEHAVIOR_RECORD_EXAMPLES.map(example => ({
  example,
  keywords: [example.title, ...example.traits, example.category].map(compact),
  content: compact(example.content).replace(/\.$/, ''),
}));

// A friend's difficulty and a negated problem ("미루지 않음") are not deficits of the student.
function hasDifficulty(text: string) {
  const evidence = text
    .replace(/(?:어려워하는|어려움을겪는|힘들어하는|도움이필요한)(?:친구|급우|또래)/g, '')
    .replace(/(?:친구|짝|급우|또래)가?(?:어려워|힘들어|어려움을겪)/g, '')
    .replace(/(?:미루|포기하|빼먹|끊|끼어들|놓치|어기|빠뜨리|잊|늦|소리지르|화를내|흐트러지)지않|안(?:미루|끊|잊)|포기안(?:함|해|하)|빠짐없이|문제없이/g, '');
  return /못|않|없|미제출|늦|놓치|놓쳐|미루|미뤄|미룸|미룬|빼먹|잊|잃어|깜빡|깜박|빠뜨|소극|산만|딴짓|딴생각|한눈|흐트러|방해|어려워|어려움|힘들어|부족|떨어|망설|서툴|포기|끼어들|가로채|끊|어기|어김|어겨|부진|무기력|불성실|위반|안(?:해|하|내는|내요|가져|챙|듣|지키|지켜|지킴|함|됨|돼|되|좋|먹|맞|옴|가|어울|집중|들어)/.test(evidence);
}

function topicMatches(part: string) {
  const text = compact(part);
  const exact = index.find(({ content }) => text === content);
  if (exact) return [{ reason: exact.example.category, titles: [exact.example.title] }];
  const difficulty = hasDifficulty(text);
  const matches: { reason: string; titles: string[] }[] = [];
  const recognized = behaviorTopics.filter(([, pattern]) => pattern.test(text));
  for (const [reason, , typical, support] of recognized) {
    let titles = difficulty ? support : typical;
    if (reason === '문제 해결' && !difficulty && /수학|계산|수리/.test(text)) titles = ['수학적 문제 해결', ...typical];
    if (reason === '정리 습관' && difficulty && !/잃어|잊|분실/.test(text)) titles = ['주변 정리 습관', '안내에 따른 정리 정돈'];
    if (reason === '정리 습관' && !difficulty && /물건.*챙/.test(text)) titles = ['자기 물건 챙기기', ...typical.slice(0, 2)];
    if (reason === '말과 예절' && difficulty && !text.includes('인사')) titles = ['상대의 불편함 살피기'];
    if (reason === '시간 약속') titles = /않|안늦|안하|안함/.test(text) ? [] : typical;
    if (reason === '수업 참여' && /태도.*안좋|무기력/.test(text)) titles = ['학습 참여 돕기'];
    if (reason === '수업 집중' && /다시.*집중|집중.*(?:되찾|회복)/.test(text)) titles = ['집중 회복'];
    if (reason === '수업 중 대화') titles = /않|안떠/.test(text) ? [] : typical;
    if (reason === '장난') titles = /장난을?(?:안|치지않|하지않|멈|그만)/.test(text) ? [] : typical;
    if (reason === '경청' && /교사|설명|선생님/.test(text)) {
      titles = difficulty ? ['안내에 집중하기'] : ['설명 경청', '꾸준한 수업 집중'];
    }
    if (/발표.*(?:경청|듣|들어|들음)/.test(text)) {
      if (reason === '경청') continue;
      if (reason === '발표') titles = difficulty ? ['안내에 집중하기'] : ['친구의 발표 경청', '상대의 말에 귀 기울이기'];
    } else if (reason === '발표') {
      const quiet = /목소리.*작|작은목소리|소리가작/.test(text);
      const nervous = /떨|긴장|수줍|부끄|쑥스/.test(text);
      if (quiet || nervous) {
        titles = [];
        if (quiet) titles.push('발표할 때 목소리 키우기');
        if (nervous) titles.push('발표할 때의 긴장', '발표 참여 망설임');
      }
    }
    if (reason === '과제 제출' && difficulty) {
      if (/어려움|어려워|힘들/.test(text)) titles = ['도움을 받아 과제 수행하기', '어려운 부분에 도전'];
      else if (/미루|미뤄|미룸|미룬/.test(text)) titles = ['과제 미루기', '제출 기한 챙기기'];
      else if (/잊|깜빡|깜박|빠뜨|미제출|안해|안내/.test(text)) titles = ['과제 제출 확인', '제출 기한 챙기기'];
    }
    if (reason === '교우 관계' && /친한친구/.test(text)) titles = ['친한 친구와의 어울림', '관심사를 나누는 대화'];
    if (reason === '친구 돕기' && /도와(?:달|주세)|도움을?받/.test(text)) titles = [];
    if (reason === '갈등 해결' && !/해결|중재|풀어|풀고|화해|조정/.test(text)) {
      titles = /지않|안싸|안다퉈|없/.test(text) ? [] : support;
    }
    if (reason === '감정 조절' && /화[를가].*(?:내|냄|소리)|짜증|폭발/.test(text) && !/진정|참|않|가라앉/.test(text)) titles = support;
    if (reason === '배려와 공감' && !difficulty && text.includes('양보')) titles = ['함께 쓰는 물건 양보', '친구의 속도 존중'];
    if (reason === '배려와 공감' && !difficulty && text.includes('위로')) titles = ['위로의 말 건네기', '친구의 기분 살피기'];
    if (reason === '음악' && /악기|피아노|연주/.test(text)) titles = ['꾸준한 반복 연습', '어려운 부분 연습하기'];
    if (reason === '체육' && /졌|져도|지면|승부|패배/.test(text)) {
      titles = /격려|축하|존중|인정/.test(text) ? ['상대방 존중하기', '친구의 실수 격려하기'] : ['경기 결과 받아들이기'];
    }
    if (titles?.length) matches.push({ reason, titles });
  }
  // Do not reverse a negated topic by falling back to an incidental matching word.
  if (recognized.length) return matches;

  // Less common habits can still match a specific trait, title, or phrase from the observation.
  // Never infer a student's behavior from the teacher's suggested follow-up.
  const words = [...new Set(part.toLowerCase().split(/\s+/)
    .map(word => word.replace(/(?:합니다|입니다|해요|하고|하는|하며|해서|에서|에게|에는|이랑|들이|들을|들과|은|는|이|가|을|를|도|에|와|과|의|함|임)$/, ''))
    .filter(word => word.length >= 2 && !/^(친구|평소|자주|자신|학생|활동|아이|수업|모습|정말|매우|조금|자기|많이|그냥|가끔|항상|보통|선생님|학교|시간|때문|다른|무척)$/.test(word)))];
  const ranked = index.flatMap(({ example, keywords, content }) => {
    if (difficulty !== (example.observationType === 'guidance')) return [];
    const word = words.find(w => keywords.includes(w) || (w.length >= 3 && (keywords.some(key => key.includes(w)) || content.includes(w))));
    if (!word) return [];
    const score = words.reduce((sum, w) => sum + (keywords.includes(w) ? 5 : keywords.some(key => key.includes(w)) ? 3 : content.includes(w) ? 1 : 0), 0);
    return [{ word, title: example.title, score }];
  }).sort((a, b) => b.score - a.score);
  return ranked.length ? [{ reason: ranked[0].word, titles: ranked.slice(0, 3).map(item => item.title) }] : [];
}

export function recommendBehaviorExamples(note: string, limit = pageSize): BehaviorRecommendation[] {
  // Split different topics but keep qualifiers attached, e.g. "발표할 때 긴장하고 목소리가 작음".
  const groups = note.trim().split(/[,，.。!?;·\n/]+/).flatMap(sentence => {
    const parts: string[] = [];
    for (const part of sentence.split(/(?<=지만|는데|하고|하며|으며|주고|리고|내고|좋고|많고|듣고|인데|으나|적이고|적이며|편이고|챙기고|들고|고서|우고|풀고|있고|없고|함|음)\s+/)) {
      const text = compact(part);
      if (!text) continue;
      if (parts.length && !behaviorTopics.some(([, pattern]) => pattern.test(text))) parts[parts.length - 1] += ' ' + part;
      else parts.push(part);
    }
    return parts.flatMap(topicMatches);
  });
  const results: BehaviorRecommendation[] = [];
  const seen = new Set<string>();
  for (let rank = 0; rank < 3; rank++) {
    for (const { titles, reason } of groups) {
      const example = byTitle.get(titles[rank]);
      if (!example || seen.has(example.id)) continue;
      results.push({ example, reason });
      seen.add(example.id);
      if (results.length === limit) return results;
    }
  }
  return results;
}

// Compare the observation itself, independently of its date, period and follow-up.
const sentenceKey = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{Cf}]/gu, '');

export function getBehaviorRecommendationPages(
  note: string,
  existingRecords: readonly Pick<BehaviorRecord, 'content'>[],
) {
  const pages: BehaviorRecommendation[][] = [];
  const matches = recommendBehaviorExamples(note, Infinity);
  if (!matches.length) return { pages, excludedCount: 0 };

  const registered = new Set<string>();
  for (const { content } of existingRecords) {
    if (!content) continue;
    registered.add(sentenceKey(content));
    for (const sentence of content.split(/[.!?。！？\r\n]+/)) {
      registered.add(sentenceKey(sentence));
    }
  }

  let excludedCount = 0;
  const seen = new Set<string>();
  const queue = matches.map(({ example, reason }) => {
    const alternatives = [example.content, ...(variants[example.title] ?? [])];
    return alternatives.flatMap((content, index) => {
      const key = sentenceKey(content);
      if (seen.has(key)) return [];
      seen.add(key);
      if (registered.has(key)) {
        excludedCount++;
        return [];
      }
      const choice = index === 0 ? example : { ...example, id: `${example.id}-alt-${index}`, content };
      return [{ example: choice, reason }];
    });
  }).filter(choices => choices.length);

  // Rotate topics so a page never shows two phrasings of the same observation.
  while (queue.length) {
    const batch = queue.splice(0, pageSize);
    pages.push(batch.map(choices => choices.shift()!));
    queue.push(...batch.filter(choices => choices.length));
  }
  return { pages, excludedCount };
}
