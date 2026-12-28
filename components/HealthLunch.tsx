import React, { useEffect, useState } from 'react';
import type { HealthSettings } from '../utils/healthLog';
import { offersSchoolLunch } from '../utils/healthLunch';
import { isScheduleDate } from '../utils/scheduleRange';

export function useLunchDefault(date: string, settings: HealthSettings) {
    const [offered, setOffered] = useState('');
    useEffect(() => {
        let active = true;
        offersSchoolLunch(date, settings).then(ok => {
            if (active) setOffered(ok ? date : '');
        });
        return () => { active = false; };
    }, [settings.schoolLunch, settings.vacations, date]);
    return offered === date && !!date;
}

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
                평일 점심은 학교 급식으로 시작
            </label>
            <p>토요일과 일요일, 공휴일, 아래에 등록한 방학에는 일반 식사로 열려요. 실제 식사 기록은 저장할 때만 생겨요.</p>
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
