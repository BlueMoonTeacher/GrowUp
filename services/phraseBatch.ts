import { estimateTaskCost } from '../constants/aiPricing.js';
import type { Assessment } from '../types';
import { phraseKey, type Grade, type Length } from '../utils/commentComposer.ts';
import { phraseChunks } from './phraseLibrary.ts';

export interface PhraseRequest {
    subject: string;
    domain: string;
    items: Assessment[];
    batchIndex: number;
    sentenceCount: number;
    cost: number | null;
    complete: boolean;
}

export type SubjectDomains = Map<string, Map<string, Assessment[]>>;

export function groupSubjectDomains(assessments: Assessment[], semester: string, combined: boolean): SubjectDomains {
    const subjects: SubjectDomains = new Map();
    for (const item of assessments) {
        if (item.isExcluded || (!combined && item.semester !== semester)) continue;
        const domain = item.domain?.trim() || '영역 없음';
        if (!subjects.has(item.subject)) subjects.set(item.subject, new Map());
        const domains = subjects.get(item.subject)!;
        if (!domains.has(domain)) domains.set(domain, []);
        domains.get(domain)!.push(item);
    }
    return subjects;
}

export function planPhrases(
    domains: Map<string, Assessment[]>, model: string, length: Length, hasText?: (key: string) => boolean,
): PhraseRequest[] {
    const requests: PhraseRequest[] = [];
    const seen = new Set<string>();
    for (const [domain, group] of domains) {
        const items = group.filter(item => !item.isExcluded);
        if (!items.length) continue;
        // Composition uses individual phrases for domains with four or more elements.
        const sets = items.length > 3 ? items.map(item => [item]) : [items];
        for (const set of sets) {
            const chunks = phraseChunks(set.length);
            const signature = phraseKey(set, chunks[0][0]);
            if (seen.has(signature)) continue; // Identical plans across semesters share a library entry.
            seen.add(signature);
            const complete = !!hasText && chunks.every(chunk => chunk.every(levels => hasText(phraseKey(set, levels))));
            chunks.forEach((chunk, batchIndex) => {
                const sentenceCount = chunk.length * 2;
                requests.push({
                    subject: set[0].subject, domain, items: set, batchIndex, sentenceCount, complete,
                    cost: estimateTaskCost('subject', model, 1, sentenceCount, length),
                });
            });
        }
    }
    return requests;
}

export function planSubjects(
    subjects: SubjectDomains, model: string, length: Length, hasText: (subject: string, key: string) => boolean,
): PhraseRequest[] {
    const requests: PhraseRequest[] = [];
    for (const [subject, domains] of subjects) {
        requests.push(...planPhrases(domains, model, length, key => hasText(subject, key)));
    }
    return requests;
}

export function selectedRequests(
    requests: PhraseRequest[], selected: ReadonlySet<string>, skipComplete: boolean,
): PhraseRequest[] {
    return requests.filter(request => selected.has(request.subject) && (!skipComplete || !request.complete));
}

export function summarizeRequests(requests: PhraseRequest[]) {
    let cost: number | null = 0;
    let sentenceCount = 0;
    for (const request of requests) {
        cost = cost === null || request.cost === null ? null : cost + request.cost;
        sentenceCount += request.sentenceCount;
    }
    return {cost, sentenceCount, calls: requests.length};
}

export const phraseLines = (text: string) => [...new Set(text.split('\n').map(s => s.trim()).filter(Boolean))];

export type PhraseDrafts = Record<string, string>;
export type PhraseResult = {levels: Grade[]; sentences: string[]}[];

export function appendPhrases(
    drafts: PhraseDrafts, bank: Record<string, string[]>, items: Assessment[], result: PhraseResult,
) {
    const next = {...drafts};
    for (const {levels, sentences} of result) {
        const key = phraseKey(items, levels);
        const original = next[key] ?? bank[key]?.join('\n') ?? '';
        const before = phraseLines(original);
        const additions = phraseLines(sentences.join('\n')).filter(s => !before.includes(s));
        if (additions.length) next[key] = [original, ...additions].filter(Boolean).join('\n');
    }
    return next;
}
