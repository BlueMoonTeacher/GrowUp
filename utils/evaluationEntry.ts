import type { Assessment } from '../types';

function timingOrder(timing?: string) {
    // '3~7월'은 시작 월, '11월 4주'는 주차까지 비교한다. 학년은 3월에 시작한다.
    const match = timing?.match(/(?:^|\D)(1[0-2]|0?[1-9])\s*(?:[~∼～–-]\s*\d{1,2}\s*)?월(?:\s*제?\s*(\d{1,2})\s*주)?/);
    if (!match) return Infinity;
    const month = Number(match[1]);
    return (month < 3 ? month + 12 : month) * 100 + Number(match[2] || 0);
}

export function entryOptions(available: Assessment[], subject: string, domain?: string) {
    const title = (a: Assessment) => a.evaluationElement || a.achievementStandard || '';
    const ordered = available.filter(a => a.subject === subject).sort((a, b) =>
        timingOrder(a.timing) - timingOrder(b.timing) || title(a).localeCompare(title(b), 'ko')
    );
    // 시기순으로 처음 등장한 영역부터 표시하고, 영역 안에서도 같은 순서를 유지한다.
    const domains = [...new Set(ordered.map(a => a.domain || '영역 없음'))];
    const currentDomain = domains.find(d => d === domain) || domains[0];
    const topics = ordered.filter(a => (a.domain || '영역 없음') === currentDomain);
    return { domains, currentDomain, topics };
}
