import type { BehaviorObservationType, BehaviorRecord } from '../types';
import { isScheduleDate } from './scheduleRange.ts';

export interface BehaviorDraft {
  date: string;
  period: string;
  content: string;
  observationType: BehaviorObservationType;
  context: string;
  followUp: string;
}

type RecordInput = Omit<BehaviorRecord, 'id'>;

const duplicateKey = (record: Pick<BehaviorRecord, 'date' | 'period' | 'content'>) =>
  JSON.stringify([record.date, record.period, record.content.trim().replace(/\s+/g, ' ')]);

export function prepareBehaviorRecords(drafts: BehaviorDraft[], existing: BehaviorRecord[]) {
  const keys = new Set(existing.map(duplicateKey));
  const records: RecordInput[] = [];
  const now = Date.now();
  for (const [index, draft] of drafts.entries()) {
    let error = '';
    if (!isScheduleDate(draft.date)) error = '관찰 날짜를 지정해 주세요.';
    else if (!draft.content.trim()) error = '관찰 내용을 입력해 주세요.';
    else if (keys.has(duplicateKey(draft))) error = '같은 날짜와 시간에 동일한 관찰 내용이 있습니다.';
    if (error) return { error: `${index + 1}번째 기록 · ${error}`, records: [] };
    keys.add(duplicateKey(draft));
    // Leave the input note, matching reason, example title and UI state on the device.
    records.push({
      date: draft.date,
      period: draft.period,
      content: draft.content.trim(),
      context: draft.context.trim(),
      followUp: draft.followUp.trim(),
      timestamp: now + index,
      observationType: draft.observationType,
      observationTypeSource: 'manual',
    });
  }
  return { error: records.length ? '' : '등록할 예문을 선택해 주세요.', records };
}
