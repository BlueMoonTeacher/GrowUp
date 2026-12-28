// 평가한 수행만 바꿔 말할 수 있도록 활용이 확실한 동사만 다룬다.
// '필요할 수 있음', '어려울 수 있음' 같은 가능성·판단은 능력으로 바꾸지 않는다.
const actions = new Set((
    '관찰 구분 구별 구성 구현 기록 기획 나열 논의 대화 독해 면담 묘사 반박 발표 발견 ' +
    '비교 분류 분석 선택 설명 설계 성찰 소통 수행 실천 실험 시도 연주 요약 적용 정리 조사 ' +
    '제시 질문 추론 측정 탐구 탐색 토론 판단 평가 표현 해석 해결 활용 협력 확인 계산 작성 ' +
    '이용 조절 제작 감상 창작 주장 소개 파악 분배 연결 완성 연습 실연 전달 점검 검토 ' +
    '인용 인식 분해 선정 인사 유추 서술 구사 발음 독창 합창 요리 연산 추정 ' +
    '이야기 말 대답 응답 예측 예상 추측 제안 상상 재구성 재현 검증 이해 증명 녹음 녹화'
).split(' '));
const verbs = new Map(Object.entries({
    쓸: '쓰는', 읽을: '읽는', 들을: '듣는', 지을: '짓는', 만들: '만드는', 풀: '푸는',
    그릴: '그리는', 나눌: '나누는', 고를: '고르는', 찾을: '찾는', 고칠: '고치는',
    나타낼: '나타내는', 드러낼: '드러내는', 부를: '부르는', 다룰: '다루는', 잴: '재는',
    밝힐: '밝히는', 셀: '세는', 펼칠: '펼치는', 바꿀: '바꾸는', 읽어낼: '읽어내는',
    세울: '세우는', 이끌: '이끄는', 짤: '짜는', 맞출: '맞추는', 도울: '돕는',
}));

export function endingFamily(sentence: string) {
    const text = sentence.trim().replace(/[.。]+$/, '').trimEnd();
    if (/수\s*있음$/.test(text)) return '수 있음';
    if (/줄\s*앎$/.test(text)) return '줄 앎';
    return text.match(/(?:보임|갖춤|드러남|나타남|있음|없음|필요함|함|[가-힣])$/)?.[0] ?? '';
}

// 도움을 받거나 일부만 수행한 기록은 어미를 바꿔도 성취의 의미가 달라질 수 있다.
const qualified = /일부|부분적|제한적|간신히|다소|가끔|조금|미흡|어려움|도움|안내|지원|힌트|지도(?:를\s*받|에\s*따|\s*하에)|시범을?\s*(?:보고|본|따라)|교사와\s*함께|순서\s*카드를\s*보며/;

// The original stays first and is always available for manual selection.
export function expressionVariants(sentence: string): string[] {
    const variants = [sentence];
    const match = /(^|[\s,])([가-힣]+)(\s*수\s*있음|\s+줄\s+앎|하는 모습을 보임|함)(\s*[.。]?\s*)$/.exec(sentence);
    if (!match) return variants;
    const [, space, word, ending, punctuation] = match;
    const prefix = sentence.slice(0, match.index) + space;
    if (qualified.test(prefix) || /(?:않|못|아닐|필요|가능성|기대|우려|예정|바람)\s*$/.test(prefix) ||
        /(?:다면|라면|으면|하면|되면|할 경우|향후|앞으로|장차|할 때에는)\s/.test(prefix)) return variants;
    if (ending === '하는 모습을 보임') {
        if (actions.has(word)) variants.push(prefix + word + '함' + punctuation);
        return variants;
    }
    if (ending === '함') {
        if (actions.has(word) && !/(?:모습|태도|노력)/.test(prefix)) {
            variants.push(prefix + word + '하는 모습을 보임' + punctuation);
        }
        return variants;
    }
    const noun = word.endsWith('할') ? word.slice(0, -1) : '';
    const active = actions.has(noun) ? noun + '하는' : verbs.get(word);
    if (!active) return variants;
    if (ending.endsWith('앎')) {
        variants.push(prefix + word + ' 수 있음' + punctuation);
        return variants;
    }
    variants.push(prefix + active + ' 능력을 갖춤' + punctuation);
    if (noun !== '이해' && noun !== '파악') variants.push(prefix + word + ' 줄 앎' + punctuation);
    return variants;
}

type Wording = {
    domain: string;
    text: string;
    family: string;
    derived: boolean;
};

export function wordingOptions(domain: string, sentences: string[]): Wording[] {
    const originals = new Set(sentences);
    const all = new Set([...sentences, ...sentences.flatMap(expressionVariants)]);
    return [...all].map(text => ({ domain, text, family: endingFamily(text), derived: !originals.has(text) }));
}

// Keep the search bounded for large phrase banks. A slot may only offer domains of equal rank.
export function createComposer(seed = 0) {
    const usage = new Map<string, number>();
    const used = (key: string) => usage.get(key) ?? 0;
    const mark = (key: string) => usage.set(key, used(key) + 1);
    const domains = (lines: Wording[]) => 'd:' + JSON.stringify(lines.map(l => l.domain).sort());
    const shape = (lines: Wording[]) => 'e:' + lines.map(l => l.family).join('|');
    const full = (lines: Wording[]) => 'c:' + lines.map(l => l.text).join(' ');
    // For a long bank retain the least-used examples of each ending in each domain.
    // The complete list remains available when the teacher changes a line by hand.
    function shortlist(options: Wording[]) {
        if (options.length <= 24) return options;
        const counts = new Map<string, number>();
        return [...options].sort((a, b) => used('t:' + a.text) - used('t:' + b.text)).filter(option => {
            const key = JSON.stringify([option.domain, option.family, option.derived]);
            const count = counts.get(key) ?? 0;
            counts.set(key, count + 1);
            return count < 4;
        });
    }
    let lastShape = '';
    return (slots: Wording[][]): Wording[] => {
        let paths: { lines: Wording[]; cost: number }[] = [{lines: [], cost: 0}];
        for (const [i, slot] of slots.entries()) {
            const options = shortlist(slot);
            const singleSource = slots.length === 1 && options.filter(o => !o.derived).length === 1;
            const next: typeof paths = [];
            for (const path of paths) {
                for (const [j, option] of options.entries()) {
                    const {family, domain, text, derived} = option;
                    if (path.lines.some(l => l.domain === domain)) continue;
                    const lines = [...path.lines, option];
                    const previous = path.lines.at(-1);
                    const repeated = path.lines.filter(l => family && l.family === family).length;
                    // Avoid identical sentences and repetitive cadences first. Prefer the supplied
                    // expressions and spread equally strong domain sets across the class.
                    let cost = path.cost + j / Math.max(1, options.length) + (derived ? 18 : 0);
                    // Rotate the position of the original wording even with every domain pinned.
                    if (derived) cost += 2 * ((i + seed + 1) % slots.length);
                    if (singleSource && seed && j === seed % options.length) cost -= 24;
                    if (path.lines.some(l => l.text === text)) cost += 5000;
                    if (repeated) {
                        // Distinct predicates such as '일부 구분함' and '연주함' are a weaker
                        // repetition than two identical predicates or two '할 수 있음' endings.
                        const sameVerb = path.lines.some(l => l.text.trim().split(/\s+/).at(-1) === text.trim().split(/\s+/).at(-1));
                        const limited = /일부|부분적|도움|지원|제한적/.test(lines.map(l => l.text).join(' '));
                        cost += (family === '함' && !sameVerb ? (limited ? 10 : 26) : 300) * repeated;
                        if (previous?.family === family) cost += 4;
                    }
                    cost += Math.min(12, used('t:' + text)) * 2;
                    if (i === slots.length - 1) {
                        cost += Math.min(8, used(domains(lines))) * 12 + Math.min(8, used(full(lines))) * 32;
                        cost += Math.min(6, used(shape(lines))) * 2 + (lastShape === shape(lines) ? 5 : 0);
                    }
                    next.push({lines, cost});
                }
            }
            paths = next.sort((a, b) => a.cost - b.cost).slice(0, 32);
        }
        const chosen = paths[0]?.lines ?? [];
        if (chosen.length) {
            lastShape = shape(chosen);
            [domains(chosen), full(chosen), lastShape, ...chosen.map(l => 't:' + l.text)].forEach(mark);
        }
        return chosen;
    };
}

// Capture the separators too, so the comparison view and the rewrite use identical boundaries.
export const commentParts = (text: string) => text.split(/([.。](?=\s|[가-힣]|$)|\r?\n)/u);

// Retain the exact order, separators and spacing of saved comments. Only recurring
// endings are eligible, and no suggestion is written without the teacher's review.
export function polishComments(rows: {id: string; text: string}[]): Map<string, string> {
    const changed = new Map<string, string>();
    const compose = createComposer();
    for (const { id, text } of rows) {
        const parts = commentParts(text);
        const slots = parts.flatMap((part, i) => i % 2 || !part.trim() ? [] : [wordingOptions(String(i), [part])]);
        const families = slots.map(slot => slot[0].family);
        if (new Set(families).size === families.length) continue;
        const options = slots.map((slot, i) => {
            const family = families[i];
            return family && families.indexOf(family) !== families.lastIndexOf(family) ? slot : [slot[0]];
        });
        for (const { domain, text: replacement } of compose(options)) parts[Number(domain)] = replacement;
        const suggestion = parts.join('');
        if (suggestion !== text) changed.set(id, suggestion);
    }
    return changed;
}
