import type { Assessment, EvaluationRecord } from '../types';

const grades = ['high', 'middle', 'low'] as const;
export type Grade = typeof grades[number];
export type Length = 'short' | 'normal' | 'long';
export const gradeLabels = {high: '잘함', middle: '보통', low: '노력요함'};
export const lengthChoices = [
    {value: 'short', text: '간결하게', detail: '2문장 기준 약 70~100자'},
    {value: 'normal', text: '보통', detail: '2문장 기준 약 100~150자'},
    {value: 'long', text: '자세하게', detail: '2문장 기준 약 150~200자'},
];
export type Bank = Record<string, string[]>;
export type DomainChoice = {
    domain: string;
    variants: string[];
    evidence: { item: Assessment; level: Grade }[];
    fallback: boolean;
};

export function levelCombinations(count: number): Grade[][] {
    if (!Number.isInteger(count) || count < 1 || count > 3) return [];
    let rows: Grade[][] = [[]];
    for (let i = 0; i < count; i++) rows = rows.flatMap(row => grades.map(level => [...row, level]));
    return rows;
}

const clean = (value?: string) => (value || '').trim().normalize('NFC').replace(/\s+/g, ' ');

function hash(text: string, initial = 2166136261) {
    let value = initial;
    for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
    return value >>> 0;
}

// 같은 평가 계획을 다시 사용하면 학년도, 학기, 문서 ID가 바뀌어도 같은 문장을 찾는다.
export function phraseKey(items: Assessment[], levels: Grade[]): string {
    const plan = JSON.stringify(items.map(item => [
        item.subject, item.domain, item.evaluationElement, item.achievementStandard, ...grades.map(level => item.criteria?.[level]),
    ].map(clean)));
    const signature = [hash(plan), hash(plan, 0x9e3779b9)].map(n => n.toString(16).padStart(8, '0')).join('');
    return `p1_${signature}_${levels.map(level => level[0]).join('')}`;
}

// 한글 음절의 종성 인덱스 중 ㄴ=4, ㄹ=8, ㄻ=10, ㅁ=16이다.
function finalConsonant(text: string) {
    const code = text.charCodeAt(text.length - 1);
    return code >= 0xac00 && code <= 0xd7a3 ? (code - 0xac00) % 28 : -1;
}

function changeEnding(text: string, offset: number) {
    return text.slice(0, -1) + String.fromCharCode(text.charCodeAt(text.length - 1) + offset);
}

// 평가 기준에서 확인한 내용만 명사형으로 바꾼다. 등급만 있거나 문장이 불완전하면 추측하지 않는다.
export function clause(value?: string): string {
    let text = clean(value).replace(/[.。]+$/, '').trim();
    if (!text || /[?!。]|\.(?!\d)/.test(text)) return '';
    text = text.replace(/(?:습니다|는다)$/, '음').replace(/하기$/, '함')
        .replace(/([가-힣])니다$/, (whole, last) => finalConsonant(last) === 17 ? changeEnding(last, -1) : whole)
        .replace(/듣음$/, '들음').replace(/짓음$/, '지음').replace(/돕음$/, '도움')
        .replace(/어렵다$/, '어려움').replace(/쉽다$/, '쉬움').replace(/답다$/, '다움')
        .replace(/안다$/, '앎').replace(/든다$/, '듦').replace(/푼다$/, '풂');
    if (text.endsWith('다')) {
        const stem = text.slice(0, -1);
        const final = finalConsonant(stem);
        if (final < 0) return '';
        if (final === 0 || final === 4) text = changeEnding(stem, 16 - final);
        else if (final === 8) text = changeEnding(stem, 2);
        else text = stem + '음';
    }
    if (text.length < 3 || /^(?:매우|아주)?(?:잘함|우수함|보통임?|노력요함|미흡함|미실시|해당없음|미입력|없음)$/.test(text.replace(/\s/g, ''))) return '';
    return [10, 16].includes(finalConsonant(text)) ? text : '';
}

function connect(text: string, index: number) {
    const stem = text.endsWith('음') ? text.slice(0, -1)
        : changeEnding(text, finalConsonant(text) === 10 ? -2 : -16);
    if (index % 2 === 1) {
        if (text.endsWith('들음')) return text.slice(0, -2) + '듣고';
        if (text.endsWith('지음')) return text.slice(0, -2) + '짓고';
        if (text.endsWith('도움')) return text.slice(0, -2) + '돕고';
        return stem.replace(/어려우$/, '어렵').replace(/쉬우$/, '쉽').replace(/다우$/, '답') + '고';
    }
    return stem + (text.endsWith('음') ? '으며' : '며');
}

function fromBank(bank: Bank, items: Assessment[], levels: Grade[]) {
    const rows = bank[phraseKey(items, levels)] || [];
    return [...new Set(rows.map(clause).filter(Boolean))];
}

// 4개 이상인 경우에도 모든 평가를 반영하되 후보 수가 지수적으로 증가하지 않게 제한한다.
function combine(parts: string[][], offset: number) {
    if (parts.length === 1) return parts[0];
    const count = parts.reduce((n, options) => n * options.length, 1);
    const sentences = new Set<string>();
    for (let i = 0; i < Math.min(24, count); i++) {
        let position = i;
        const chosen = parts.map(options => {
            const phrase = options[((count > 24 ? offset : 0) + position) % options.length];
            position = Math.floor(position / options.length);
            return phrase;
        });
        const clauses = [...new Set(chosen)];
        sentences.add(clauses.map((part, j) => j === clauses.length - 1 ? part : connect(part, j)).join(' '));
    }
    return [...sentences];
}

function rotate<T>(values: T[], offset: number) {
    const index = offset % values.length;
    return values.slice(index).concat(values.slice(0, index));
}

function orderVariants(values: string[], length: Length, offset: number) {
    // 문장을 자르거나 늘리지 않고 두 문장 기준 약 70~100, 100~150, 150~200자에 가까운 후보를 먼저 둔다.
    const [min, max] = length === 'short' ? [35, 50] : length === 'normal' ? [50, 75] : [75, 100];
    const penalty = (s: string) => Math.ceil(Math.max(min - s.length, 0, s.length - max) / 10);
    return rotate(values, offset).sort((a, b) => penalty(a) - penalty(b)).map(value => value + '.');
}

export function domainRank(evidence: DomainChoice['evidence']) {
    return evidence.reduce((sum, e) => sum + grades.indexOf(e.level), 0) / evidence.length;
}

export function composeDomains(
    items: Assessment[], evaluations: Record<string, Record<string, EvaluationRecord>>, studentId: string,
    bank: Bank, length: Length, seed: number,
): DomainChoice[] {
    const byDomain = new Map<string, DomainChoice['evidence']>();
    for (const item of items) {
        const level = evaluations[item.id]?.[studentId]?.level;
        if (item.isExcluded || (level !== 'high' && level !== 'middle' && level !== 'low')) continue;
        const domain = item.domain?.trim() || '영역 없음';
        if (!byDomain.has(domain)) byDomain.set(domain, []);
        byDomain.get(domain)!.push({ item, level });
    }

    const ranked = new Map<number, DomainChoice[]>();
    for (const [domain, evidence] of byDomain) {
        // 후보가 두 개씩일 때도 영역마다 서로 다른 조합이 나오도록 상위 비트까지 사용한다.
        const fingerprint = hash(studentId + domain);
        const offset = (fingerprint ^ (fingerprint >>> 16)) >>> 0;
        let fallback = false;
        let values = evidence.length >= 2 && evidence.length <= 3
            ? fromBank(bank, evidence.map(e => e.item), evidence.map(e => e.level)) : [];
        if (!values.length) {
            const parts = evidence.map(({ item, level }) => {
                const phrases = fromBank(bank, [item], [level]);
                if (phrases.length) return phrases;
                fallback = true;
                const criterion = clause(item.criteria?.[level]);
                return criterion ? [criterion] : [];
            });
            // 일부 근거만 골라 쓰면 학생의 성취 수준이 왜곡될 수 있다.
            if (parts.some(options => !options.length)) continue;
            values = combine(parts, offset);
        }
        const variants = rotate(orderVariants(values, length, offset), seed);
        // 평가 수가 많은 영역이 유리해지지 않도록 수준의 평균으로 정렬한다. 동점일 때만 순서를 섞는다.
        const rank = domainRank(evidence);
        if (!ranked.has(rank)) ranked.set(rank, []);
        ranked.get(rank)!.push({ domain, variants, evidence, fallback });
    }
    return [...ranked.keys()].sort((a, b) => a - b)
        .flatMap(rank => rotate(ranked.get(rank)!, hash(studentId) + seed));
}

export function pickDomains(choices: DomainChoice[], common: string[], count: number): DomainChoice[] {
    const available = new Map(choices.map(choice => [choice.domain, choice]));
    const order = new Set([...common, ...available.keys()]);
    return [...order].filter(name => available.has(name)).slice(0, Math.max(0, count))
        .map(name => available.get(name)!);
}
