import type { Assessment, EvaluationRecord, Student } from '../types';
import { observationDrafts } from './observationDraft.ts';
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

export type ReviewDraft = ObservationReviewRow & {
    options: ReturnType<typeof observationDrafts>;
    index: number;
    draft: string;
    checked: boolean;
    conflict: boolean;
    undo?: {draft: string; index: number; checked: boolean};
};

export function createReviewDraft(row: ObservationReviewRow, offset: number): ReviewDraft {
    const evidence = [...row.evidence].sort((a,b) => Number(b.level === 'low') - Number(a.level === 'low'));
    const options = observationDrafts(evidence, offset);
    const index = Math.max(0, options.findIndex(option => isObservationChange(row.original, option.text)));
    return {...row, evidence, options, index, draft: options[index]?.text ?? '', checked: false, conflict: false};
}

export function manuallyEdited(row: ReviewDraft) {
    return isObservationChange(row.original, row.draft) && row.draft.trim() !== row.options[row.index]?.text;
}

export function hasUnsavedEdit(row: ReviewDraft) {
    return row.conflict || manuallyEdited(row) || !!(row.undo && manuallyEdited({...row, ...row.undo}));
}

export function replaceDraft(row: ReviewDraft, action: 'next' | 'original' | 'undo'): ReviewDraft {
    if (row.conflict) return row;
    if (action === 'undo') return {...row, ...row.undo, undo: undefined};
    const {draft, index, checked} = row;
    // More than one reroll must not lose the teacher's last hand-written draft.
    const undo = row.undo && manuallyEdited({...row, ...row.undo}) ? row.undo : {draft, index, checked};
    if (action === 'original') return {...row, draft: row.original, checked: false, undo};
    for (let i = 1; i <= row.options.length; i++) {
        const next = (index + i) % row.options.length;
        const text = row.options[next].text;
        if (text !== draft.trim() && isObservationChange(row.original, text)) {
            return {...row, draft: text, index: next, checked: false, undo};
        }
    }
    return row;
}
