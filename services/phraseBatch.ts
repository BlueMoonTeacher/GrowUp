import { estimateTaskCost } from '../constants/aiPricing.js';
import type { Assessment } from '../types';
import { phraseKey, type Grade, type Length } from '../utils/commentComposer.ts';
import { phraseChunks } from './phraseLibrary.ts';

export interface PhraseRequest {
    domain: string;
    items: Assessment[];
    batchIndex: number;
    sentenceCount: number;
    cost: number | null;
    complete: boolean;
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
                    domain, items: set, batchIndex, sentenceCount, complete,
                    cost: estimateTaskCost('subject', model, 1, sentenceCount, length),
                });
            });
        }
    }
    return requests;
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
