import type { Assessment, EvaluationRecord, Student } from '../types';
import { composeDomains, domainRank, pickDomains, type Bank, type DomainChoice, type Length } from './commentComposer.ts';
import { createComposer, endingFamily, wordingOptions } from './commentEndings.ts';
import { observationEvidence, suggestObservation, type ObservationDraft } from './observationComment.ts';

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
    observations?: Record<string, ObservationDraft>;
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
        evidence: observationEvidence(items, evaluations, student.id),
    }));
}

// Allocate a class once per combination. Checking a row or editing one student should
// never change the text proposed for a different student.
export function composeClass(
    candidates: ReturnType<typeof makeCandidates>, common: string[], count: number, seed: number,
) {
    const compose = createComposer(seed);
    return candidates.map(({student, choices, evidence}) => {
        const slots = pickDomains(choices, common, count);
        const choicesByRank = new Map<number, DomainChoice[]>();
        const options = new Map(choices.map(c => [c.domain, wordingOptions(c.domain, c.variants)]));
        for (const choice of choices) {
            if (common.includes(choice.domain)) continue;
            const rank = domainRank(choice.evidence);
            if (!choicesByRank.has(rank)) choicesByRank.set(rank, []);
            choicesByRank.get(rank)!.push(choice);
        }
        const groups = slots.map(choice => {
            const eligible = common.includes(choice.domain) ? [choice] : choicesByRank.get(domainRank(choice.evidence))!;
            return eligible.flatMap(c => options.get(c.domain)!);
        });
        const lines = compose(groups).map(({domain, text}) => ({domain, text}));
        const expanded = choices.map(c => ({
            ...c, variants: options.get(c.domain)!.map(o => o.text),
        }));
        return {student, choices: expanded, lines, evidence, suggested: suggestObservation(evidence)};
    });
}

// Prefer a new cadence on a manual domain swap. Keep all alternatives reachable.
export function alternateLine(choice: DomainChoice, lines: Line[], index: number) {
    const otherEndings = lines.filter((_, i) => i !== index).map(l => endingFamily(l.text));
    const clashes = (text: string) => Number(otherEndings.includes(endingFamily(text)));
    const options = [...choice.variants].sort((a, b) => clashes(a) - clashes(b));
    const next = choice.domain === lines[index].domain ? options.indexOf(lines[index].text) + 1 : 0;
    const text = options[next % options.length];
    return { domain: choice.domain, text };
}

export function previewRows(
    candidates: ReturnType<typeof makeCandidates>, common: string[], count: number, {edits, checked, seed, observations}: PreviewState,
    proposals = composeClass(candidates, common, count, seed),
) {
    return proposals.map(({student, choices, lines: proposed, evidence, suggested}) => {
        const {id} = student;
        const observation = observations?.[id] ?? {enabled: suggested, text: ''};
        const lines = observation.enabled ? [] : edits[id] ?? proposed;
        const missing = observation.enabled ? [] : common.filter(name => !lines.some(l => l.domain === name));
        const short = !observation.enabled && lines.length < count;
        const comment = observation.enabled ? observation.text.trim() : lines.map(l => l.text.trim()).join(' ');
        const ready = observation.enabled ? !!evidence.length && !!comment : !!lines.length && lines.every(l => l.text.trim());
        const review = !observation.enabled && (suggested || !!missing.length || (short && lines.length === 1));
        return {student, choices, lines, comment, ready, missing, short, review, evidence, observation, suggested,
            selected: ready && (checked[id] ?? !review)};
    });
}
