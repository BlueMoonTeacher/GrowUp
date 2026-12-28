import type { Assessment, EvaluationRecord, Student } from '../types';
import { observationEvidence, suggestObservation, type ObservationEvidence } from './observationComment.ts';

export type ObservationReviewRow = {
    student: Student;
    original: string;
    evidence: ObservationEvidence[];
    lowCount: number;
};

export function observationReviewRows(
    students: Student[],
    comments: Record<string, string>,
    items: Assessment[],
    evaluations: Record<string, Record<string, EvaluationRecord>>,
): ObservationReviewRow[] {
    const rows: ObservationReviewRow[] = [];
    for (const student of students) {
        const original = comments[student.id];
        if (typeof original !== 'string' || !original.trim()) continue;
        const evidence = observationEvidence(items, evaluations, student.id);
        if (!suggestObservation(evidence)) continue;
        const lowCount = evidence.filter(entry => entry.level === 'low').length;
        rows.push({student, original, evidence, lowCount});
    }
    return rows;
}

export function isObservationChange(original: string, draft: string): boolean {
    const next = draft.trim();
    return next.length > 0 && next !== original.trim();
}
