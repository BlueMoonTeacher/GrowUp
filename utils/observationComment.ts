import type { Assessment, EvaluationRecord } from '../types';
import type { Grade } from './commentComposer';

export type ObservationEvidence = { item: Assessment; level: Grade };
export type ObservationDraft = { enabled: boolean; text: string };

// Use the selected assessment scope, before ranking domains or dropping incomplete rubrics.
// This is an editor default only. It is not a student attribute or part of the report.
export function observationEvidence(
    items: Assessment[], evaluations: Record<string, Record<string, EvaluationRecord>>, studentId: string,
): ObservationEvidence[] {
    const seen = new Set<string>();
    const result: ObservationEvidence[] = [];
    for (const item of items) {
        if (item.isExcluded || seen.has(item.id)) continue;
        const level = evaluations[item.id]?.[studentId]?.level;
        if (level !== 'low' && level !== 'middle' && level !== 'high') continue;
        result.push({item, level});
        seen.add(item.id);
    }
    return result;
}

export function suggestObservation(evidence: ObservationEvidence[]) {
    const low = evidence.filter(e => e.level === 'low').length;
    return low >= 2 && low * 2 >= evidence.length;
}

export const supports = [
    '교사와 함께', '교사의 시범을 보고', '말로 힌트를 듣고', '순서 카드를 보며',
];

// Suggestions only become text after the teacher explicitly chooses an observed action.
export function appendObservation(text: string, action: string, support = '') {
    const sentence = action.trim();
    if (!sentence || text.includes(sentence)) return text;
    const addition = [support.trim(), sentence].filter(Boolean).join(' ');
    return text.trim() ? text.trimEnd() + ' ' + addition : addition;
}
