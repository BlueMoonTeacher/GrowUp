import { clause } from './commentComposer.ts';
import type { ObservationEvidence } from './observationComment';
import { observationPractice } from './observationPractice.ts';

export type ObservationDraftOption = {text: string; sources: ObservationEvidence[]};

const clean = (text?: string) => (text ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
const labelOnly = /^(?:잘함|보통|노력\s*요함|미실시|미입력|해당\s*없음|없음|[-.]+)$/;
const privateOrNegative = /특수교육|장애|부진|학습\s*결손|미달|미흡|부족|저조|미실시|노력\s*요함|못(?:하|함)|어려(?:움|워|워함|운)|수\s*없/;

// Only use the criterion for the recorded level. Never turn '할 수 있음' into a claim
// that the student actually did it or infer an observed action from an example.
function criterionFor({item, level}: ObservationEvidence) {
    const source = clean(item.criteria?.[level]);
    if (privateOrNegative.test(source) || labelOnly.test(source)) return '';
    const text = clause(source);
    if (!text || text.length < 6) return '';
    if (level !== 'low') return text + '.';
    // Keep explicit partial performance or attempts, including any assistance.
    if (/일부|부분적|한 가지|첫 단계|시도|따라 (?:함|읽|쓰|말)|연습|참여/.test(text)
        && !/수\s*있음|줄\s*앎|능력을 갖춤/.test(text)) return text + '.';
    return '';
}

function objectPhrase(text: string) {
    if (!/[가-힣]$/.test(text) || /[을를]$/.test(text)) return text;
    return text + ((text.charCodeAt(text.length - 1) - 0xac00) % 28 ? '을' : '를');
}

// Use the task name intact if we cannot reliably inflect the last verb.
function taskSentences(label: string): string[] {
    if (!label || label.length > 55 || labelOnly.test(label) || privateOrNegative.test(label) ||
        /[?!。]|\.(?!\d)|(?:다|음|함|임|됨)$/.test(label)) return [];
    const concept = label.match(/^(.+?)\s*(?:알기|이해하기|익히기|파악하기|알아보기)$/)?.[1];
    if (concept && /[가-힣]$/.test(concept) && !/(?:로|며|고|해|에|게)$/.test(concept)) {
        const object = objectPhrase(concept);
        return [object + ' 익히는 단계임.', object + ' 구체적인 예와 함께 살펴볼 필요가 있음.'];
    }
    const action = label.match(/^(?:(.+) )?((?:[가-힣]+하|쓰|찾|고르|읽|나누|그리|세|재|듣|풀|만들|다루|짓|꾸미|부르|주고받)기)$/);
    if (action) {
        const [, prefix, verb] = action;
        const stem = verb.slice(0, -1).replace(/풀$/, '푸').replace(/들$/, '드');
        const before = prefix && /(?:글|낱말|노래|그림|수|길이|넓이|방법|원리|문제|가락|작품|자료|특징|차이점|과정|결과|모습|의견|생각|내용)$/.test(prefix)
            ? objectPhrase(prefix) : prefix;
        const skill = (before ? before + ' ' : '') + stem + '는';
        return [skill + ' 방법을 익히는 단계임.', skill + ' 과정을 단계별로 연습할 필요가 있음.'];
    }
    const topic = '‘' + label + '’';
    return [topic + '의 기초를 익히는 단계임.', topic + '에 관한 기초 연습이 필요함.'];
}

function wording(source: ObservationEvidence) {
    const {item, level} = source;
    const criterion = criterionFor(source);
    const label = clean(item.evaluationElement).replace(/^[•·◦*-]\s*/, '').replace(/[.。]$/, '');
    if (level !== 'low') return {source, criterion, focus: '', practice: [] as string[]};
    const subject = clean(item.subject);
    const topic = label && !labelOnly.test(label) ? label : clean(item.criteria?.[level]);
    let practice = observationPractice(subject, topic || clean(item.achievementStandard));
    if (!practice.length) practice = taskSentences(label);
    const focus = practice.find(text => text.endsWith('단계임.')) ?? '';
    return {source, criterion, focus, practice};
}

type Wording = ReturnType<typeof wording>;

// Draft a strength or a learning focus, then one concrete next step. Only vary
// between equally rated choices, and keep the sources attached for teacher review.
export function observationDrafts(evidence: ObservationEvidence[], offset = 0): ObservationDraftOption[] {
    const available = evidence.filter(({item}) => !item.isExcluded).map(wording);
    const low = available.filter(w => w.source.level === 'low' && (w.focus || w.criterion || w.practice.length));
    if (!low.length) return [];
    const strong = available.filter(w => w.source.level !== 'low' && w.criterion);
    const best = strong.some(w => w.source.level === 'high') ? strong.filter(w => w.source.level === 'high') : strong;
    const starts = best.length ? best : low.filter(w => w.criterion || w.focus)
        .sort((a, b) => Number(!!b.criterion) - Number(!!a.criterion));
    const results: ObservationDraftOption[] = [];
    const alternatives: ObservationDraftOption[] = [];
    const seen = new Set<string>();
    const add = (first: Wording, left: string, next?: Wording, right?: string, extra = false) => {
        const text = [left, right].filter(Boolean).join(' ');
        if (!text || seen.has(text)) return;
        seen.add(text);
        const list = extra ? alternatives : results;
        list.push({text, sources: next ? [first.source, next.source] : [first.source]});
    };
    for (const first of starts) {
        const left = first.criterion || first.focus;
        const rest = low.filter(next => first.source.item.id !== next.source.item.id &&
            (!first.focus || first.focus !== next.focus) &&
            (!first.practice.length || !first.practice.includes(next.practice[0])));
        const different = rest.filter(next => next.source.item.domain !== first.source.item.domain);
        for (const next of different.length ? different : rest) {
            const options = [next.criterion, ...next.practice].filter(Boolean);
            const varied = options.filter(text => !text.endsWith(left.slice(-3)));
            for (const [i, right] of (varied.length ? varied : options).entries()) {
                if (right !== left) add(first, left, next, right, i > 0);
            }
        }
    }
    results.push(...alternatives);
    if (!results.length) {
        for (const row of low) for (const text of [row.criterion, ...row.practice, row.focus]) add(row, text);
    }
    const index = offset % (results.length || 1);
    return results.slice(index).concat(results.slice(0, index));
}
