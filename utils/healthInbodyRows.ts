import { bodyKeys, type HealthEntry, type BodyInput } from './healthLog.ts';
import type { InbodyRow } from './healthInbodyImport.ts';

export const inbodyKey = (row: InbodyRow) => 'inbody_' + row.date + '_' + row.input.time.replace(':','');
export type ReviewRow = InbodyRow & { id:string; status?:string };

function same(a: BodyInput, b: BodyInput) {
    return bodyKeys.every(key => a[key] === b[key]);
}

// Distinguish multiple visits on one day, but don't double-count a date-only export.
export function reviewInbody(rows: InbodyRow[], history: HealthEntry[]): ReviewRow[] {
    const days = new Map<string, BodyInput[]>();
    for (const item of history) {
        if (item.kind !== 'body' || item.source !== 'inbody') continue;
        if (!days.has(item.date)) days.set(item.date, []);
        days.get(item.date)!.push(item);
    }
    const seen = new Map<string, ReviewRow>();
    const reviewed: ReviewRow[] = [];
    for (const row of rows) {
        const { date, input } = row;
        const id = inbodyKey(row);
        const existing = (days.get(date) ?? []).find(m => m.time === input.time ||
            ((m.time === '00:00' || input.time === '00:00') && same(m,input)));
        const prior = seen.get(id);
        const item: ReviewRow = { ...row, id };
        if (existing) item.status = same(existing,input) ? '이미 저장됨' : '기존 시각과 겹침';
        else if (prior) {
            if (same(prior.input,input)) item.status = '파일 내 중복';
            else item.status = prior.status = '같은 시각에 다른 값';
        } else seen.set(id,item);
        reviewed.push(item);
    }
    return reviewed.sort((a,b) => b.id.localeCompare(a.id));
}
