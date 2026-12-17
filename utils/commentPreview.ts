import type { Assessment, EvaluationRecord, Student } from '../types';
import { composeDomains, pickDomains, type Bank, type DomainChoice, type Length } from './commentComposer.ts';

export type Preferences = {
    combined: boolean;
    count: number;
    length: Length;
    common: string[];
    omitted: string[];
};

export type Line = { domain: string; text: string };
export type PreviewState = {
    seed: number;
    edits: Record<string, Line[]>;
    checked: Record<string, boolean>;
};

export function emptyPreview(): PreviewState {
    return {seed: 0, edits: {}, checked: {}};
}

export const asLine = ({domain, variants}: DomainChoice): Line => ({domain, text: variants[0]});
export const toggle = (list: string[], item: string) => list.includes(item) ? list.filter(v => v !== item) : [...list, item];

export function activeCommon(domains: Map<string, Assessment[]>, prefs: Preferences): string[] {
    return prefs.common.filter(name => domains.get(name)?.some(a => !prefs.omitted.includes(a.id)));
}

export function makeCandidates(
    items: Assessment[], students: Student[], evaluations: Record<string, Record<string, EvaluationRecord>>,
    bank: Bank, length: Length, seed: number,
) {
    return students.map(student => ({
        student, choices: composeDomains(items, evaluations, student.id, bank, length, seed),
    }));
}

export function previewRows(
    candidates: ReturnType<typeof makeCandidates>, common: string[], count: number, {edits, checked}: PreviewState,
) {
    return candidates.map(({student, choices}) => {
        const {id} = student;
        const lines = edits[id] ?? pickDomains(choices, common, count).map(asLine);
        const missing = common.filter(name => !lines.some(l => l.domain === name));
        const short = lines.length < count;
        const comment = lines.map(l => l.text.trim()).join(' ');
        const ready = !!lines.length && lines.every(l => l.text.trim());
        const review = !!missing.length || (short && lines.length === 1);
        return {student, choices, lines, comment, ready, missing, short, review, selected: ready && (checked[id] ?? !review)};
    });
}
