import React, { useEffect, useMemo, useState } from 'react';
import type { HealthSettings } from '../utils/healthLog';
import { offersSchoolLunch, parseSchoolLunch, type SchoolLunch } from '../utils/healthLunch';
import { getSchoolLunch } from '../services/neisService';
import { isScheduleDate } from '../utils/scheduleRange';

export type LunchSchool = { office?: string; code?: string };
type Result = { status: 'off' | 'loading' | 'unconfigured' | 'none' | 'error' | 'ready'; meal?: SchoolLunch };

export function useSchoolLunch(date: string, { schoolLunch, vacations }: HealthSettings, { office, code }: LunchSchool) {
    const [attempt, refresh] = useState(0);
    const query = useMemo(() => ({ date, schoolLunch, vacations, office, code, attempt }),
        [date, schoolLunch, vacations, office, code, attempt]);
    const [result, setResult] = useState<Result & { query: typeof query }>();
    useEffect(() => {
        let active = true;
        const load = async (): Promise<Result> => {
            if (!await offersSchoolLunch(query.date, query) || !active) return { status: 'off' };
            if (!query.office || !query.code) return { status: 'unconfigured' };
            const rows = await getSchoolLunch(query.office, query.code, query.date);
            const meal = parseSchoolLunch(rows, query.date);
            return meal ? { status: 'ready', meal } : { status: 'none' };
        };
        load().then(value => { if (active) setResult({ ...value, query }); })
            .catch(() => { if (active) setResult({ status: 'error', query }); });
        return () => { active = false; };
    }, [query]);
    // Never show the last school's menu while a new school or date is loading.
    const state: Result = result?.query === query ? result : { status: date && schoolLunch ? 'loading' : 'off' };
    return { ...state, date, retry: () => refresh(n => n + 1) };
}

export type LunchResult = ReturnType<typeof useSchoolLunch>;

type Props = {
    settings: HealthSettings;
    busy: boolean;
    onSave: (patch: Partial<HealthSettings>) => Promise<void>;
    onClose: () => void;
};

export function LunchSettings({settings, busy, onSave, onClose}: Props) {
    const [enabled, setEnabled] = useState(settings.schoolLunch);
    const [vacations, setVacations] = useState(settings.vacations);
    const [error, setError] = useState('');
    const save = async (event: React.FormEvent) => {
        event.preventDefault();
        if (vacations.some(v => !isScheduleDate(v.start) || !isScheduleDate(v.end) || v.start > v.end)) {
            setError('방학 시작일과 종료일을 확인해 주세요.');
            return;
        }
        try {
            await onSave({schoolLunch:enabled, vacations});
            onClose();
        } catch {
            setError('설정을 저장하지 못했어요. 연결을 확인해 주세요.');
        }
    };
    return <form onSubmit={save}>
        <fieldset disabled={busy}>
            <label className="hj-check">
                <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)}/>
                오늘의 학교 급식 1인분 자동 기록
            </label>
            <p>나의 건강을 열면 나이스 중식 1인분을 오늘 낮 12시 식사로 기록하고 단백질 합계에 더해요. 이미 점심을 기록한 날은 건너뛰어요.</p>
            <p>먹은 양은 메뉴를 눌러 수정할 수 있어요. 출장 등으로 급식을 먹지 않은 날은 ‘급식 빼기’를 눌러 주세요.</p>
            <p>주말, 공휴일, 방학, 급식이 없는 날과 과거 날짜는 자동으로 기록하지 않아요.</p>
            <div className="hj-row">
                <h3>방학과 급식 없는 날</h3>
                <button type="button" className="work-button" onClick={() => setVacations([...vacations, {start:'',end:''}])}>기간 추가</button>
            </div>
            {vacations.map((v,i) => <div key={i} className="hj-vacation">
                {(['start','end'] as const).map(key => <label key={key}>{key === 'start' ? '시작일' : '종료일'}
                    <input type="date" required min={key === 'end' && v.start || undefined} value={v[key]}
                        onChange={event => {
                            const next = {...v, [key]:event.target.value};
                            if (key === 'start' && (!v.end || v.end === v.start)) next.end = next.start;
                            setVacations(vacations.map((item,j) => j === i ? next : item));
                            setError('');
                        }}/>
                </label>)}
                <button type="button" className="hj-delete" aria-label={`${i+1}번 기간 삭제`}
                    onClick={() => setVacations(vacations.filter((_,j) => i !== j))}>삭제</button>
            </div>)}
            {error && <p role="alert">{error}</p>}
        </fieldset>
        <footer>
            <button type="button" className="work-button" disabled={busy} onClick={onClose}>취소</button>
            <button type="submit" className="work-primary" disabled={busy}>저장하기</button>
        </footer>
    </form>;
}
