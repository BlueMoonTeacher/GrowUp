import type { EvaluationExceptionReason, EvaluationLevel, Student } from '../types';

export type EntryChange = { level: EvaluationLevel, exceptionReason?: EvaluationExceptionReason | '' };
type Scores = Record<string, EntryChange>;
type Roster = Pick<Student, 'id'>[];
type Update = [studentId: string, value: EntryChange];

export const isUnrecorded = (record?: EntryChange) =>
    !record?.level || (record.level === 'none' && !record.exceptionReason);

const matches = (record: EntryChange | undefined, value: EntryChange) =>
    (record?.level || 'none') === value.level && record?.exceptionReason === value.exceptionReason;

// 학생 순서나 화면 필터와 무관하게 결과만 복사한다. 원본 문서 ID는 가져오지 않는다.
export function copyScores(roster: Roster, score: (id: string) => EntryChange | undefined) {
    const entries = new Map<string, EntryChange>();
    for (const { id } of roster) {
        const value = score(id);
        if (!value || isUnrecorded(value)) continue;
        entries.set(id, value.level === 'none'
            ? { level: 'none', exceptionReason: value.exceptionReason }
            : { level: value.level });
    }
    return entries;
}

export function planPaste(roster: Roster, copied: ReadonlyMap<string, EntryChange>, saved: Scores, changes: Scores) {
    const insert: Update[] = [], replace: Update[] = [];
    for (const { id } of roster) {
        const value = copied.get(id);
        if (!value || matches(changes[id] || saved[id], value)) continue;
        // 저장 전 삭제나 미실시 사유 선택 중인 칸도 덮어쓰기 동의가 필요하다.
        const group = changes[id] || !isUnrecorded(saved[id]) ? replace : insert;
        group.push([id, value]);
    }
    return { insert, replace };
}

export function applyScores(saved: Scores, changes: Scores, updates: Update[]) {
    const next = { ...changes };
    for (const [id, value] of updates) {
        if (matches(saved[id], value)) delete next[id];
        else next[id] = value;
    }
    return next;
}
