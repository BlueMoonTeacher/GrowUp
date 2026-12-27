import React, { useEffect, useState } from 'react';
import { useModal } from '../context/ModalContext';
import { useHealthLog } from '../hooks/useHealthLog';
import { healthTotals, type HealthEntry, type HealthInput, type HealthSettings } from '../utils/healthLog';
import { toYmd } from '../utils/checklistPeriod';
import { isScheduleDate, shiftScheduleDate } from '../utils/scheduleRange';
import HealthEditor, { type HealthEdit } from './HealthEditor';
import './HealthJournal.css';

const paths = {
    water: 'M12 2C10 6 4.5 10.8 4.5 15a7.5 7.5 0 0 0 15 0C19.5 10.8 14 6 12 2Z M8.5 15a3.5 3.5 0 0 0 3.5 3.5',
    coffee: 'M3 8h14v6a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6ZM17 9h1a3.5 3.5 0 0 1 0 7h-1.3M6 3v2m4-2v2m4-2v2',
    exercise: 'M6 5H3.5v14H6V5Zm14.5 0H18v14h2.5V5ZM6 12h12M1 10v4m22-4v4',
    edit: 'm15 5 4 4M4 16 17 3a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1Z',
    plus: 'M5 12h14M12 5v14',
    prev: 'm15 5-7 7 7 7', next: 'm9 5 7 7-7 7',
    calendar: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18',
    settings: 'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
};
function Icon({ name }: { name: keyof typeof paths }) {
    return <svg aria-hidden="true" viewBox="0 0 24 24" className="hj-icon">
        <path d={paths[name]} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>;
}

const amount = (n: number) => n.toLocaleString('ko-KR');
const clock = () => new Date().toTimeString().slice(0, 5);
const dayLabel = (date: string) => new Date(date + 'T12:00:00').toLocaleDateString('ko-KR', {
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'short',
});

function useToday() {
    const [today, setToday] = useState(() => toYmd(new Date()));
    useEffect(() => {
        const refresh = () => setToday(toYmd(new Date()));
        const timer = window.setInterval(refresh, 30000);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, []);
    return today;
}

function WaterTracker({ total, settings, disabled, add, custom, isToday }: {
    total: number; settings: HealthSettings; disabled: boolean;
    add: (ml: number) => void; custom: () => void; isToday: boolean;
}) {
    const goal = settings.waterGoal;
    const remaining = Math.max(goal - total, 0);
    const percent = remaining ? Math.min(99, Math.round(total / goal * 100)) : 100;
    const caption = !remaining ? '물 마시기 목표를 달성했어요!'
        : !isToday ? '목표까지 ' + amount(remaining) + ' mL'
        : !total ? '하마랑 첫 잔을 마셔 볼까요?'
        : remaining <= settings.cupMl ? '이제 ' + amount(remaining) + ' mL면 목표 달성!'
        : '목표까지 ' + amount(remaining) + ' mL 남았어요.';
    const secondMl = settings.cupMl === 500 ? 250 : 500;
    return <section className="hj-water" aria-label="물 마시기" data-complete={!remaining}>
        <div className="hj-water-info">
            <h2><Icon name="water"/>마신 물</h2>
            <div className="hj-water-total"><strong>{amount(total)}</strong> / {amount(goal)} mL</div>
            <div className="hj-level">
                <progress value={Math.min(total, goal)} max={goal} aria-label="물 목표 달성률" />
                <b>{percent}%</b>
            </div>
            <p aria-live="polite">{caption}</p>
        </div>
        <div className="hj-pond">
            <img key={total} className="hj-hippo" src="/health-hippo.png" alt="물컵을 든 새싹 하마" width="1300" height="1210"/>
            {!remaining && <svg aria-hidden="true" className="hj-sparkles" viewBox="0 0 200 180">
                <path d="M24 30Q26 45 38 47Q26 49 24 64Q22 49 10 47Q22 45 24 30ZM166 8Q168 21 178 23Q168 25 166 38Q164 25 154 23Q164 21 166 8ZM183 54Q184 61 191 62Q184 63 183 70Q182 63 175 62Q182 61 183 54Z"/>
            </svg>}
        </div>
        <div className="hj-water-actions">
            {[settings.cupMl, secondMl].map(ml =>
                <button key={ml} className="work-button" disabled={disabled} onClick={() => add(ml)}
                    aria-label={'물 ' + ml + 'mL 추가'}><Icon name="plus"/>{amount(ml)} mL</button>)}
            <button className="work-button" disabled={disabled} onClick={custom} aria-label="물 직접 입력">직접 입력</button>
        </div>
    </section>;
}

function RecordRow({ entry, edit, disabled }: { entry: HealthEntry; edit: () => void; disabled: boolean }) {
    const label = entry.kind === 'water' ? '물' : entry.name;
    const amountLabel = entry.kind === 'exercise' ? (entry.minutes ? entry.minutes + '분' : '')
        : amount(entry.ml) + ' mL';
    return <li>
        <button className="hj-record" disabled={disabled} onClick={edit}
            aria-label={entry.time + ' ' + label + ' ' + amountLabel + ' 수정'}>
            <time dateTime={entry.date + 'T' + entry.time}>{entry.time}</time>
            <span className={'hj-kind hj-' + entry.kind + '-ink'}><Icon name={entry.kind}/></span>
            <span className="hj-description"><strong>{label}</strong>
                {entry.kind === 'exercise' && entry.note && <span>{entry.note}</span>}
                {entry.kind === 'coffee' && <span>{entry.shots > 0 && entry.shots + '샷 · '}카페인 약 {amount(entry.caffeine)} mg</span>}
            </span>
            <strong>{amountLabel}</strong><Icon name="edit"/>
        </button>
    </li>;
}

export default function HealthJournal({ uid }: { uid: string }) {
    const today = useToday();
    const [picked, setPicked] = useState('');
    const [editor, setEditor] = useState<HealthEdit | null>(null);
    const date = editor?.date || picked || today;
    const { entries, settings, loading, error, saving, retry, saveEntry, saveSettings, removeEntry } = useHealthLog(uid, date);
    const { showToast } = useModal();
    const totals = healthTotals(entries);
    const exercises = entries.filter(a => a.kind === 'exercise');
    const coffee = {
        kind: 'coffee' as const, name: '브레빌 아메리카노', ml: settings.coffeeMl,
        shots: settings.shots, caffeine: settings.mgPerShot * settings.shots,
    };
    const disabled = saving || loading || !!error;
    const changeDay = (value: string) => {
        if (isScheduleDate(value) && value <= today && !saving) setPicked(value === today ? '' : value);
    };
    const add = async (input: HealthInput) => {
        try {
            await saveEntry(input);
            showToast(input.kind === 'water' ? '물 ' + input.ml + ' mL 추가' : '커피 한 잔 추가', 1500);
        } catch {
            showToast('저장하지 못했어요. 연결을 확인하고 다시 시도해 주세요.');
        }
    };
    const open = (input: HealthInput, id?: string) => setEditor({ date, input, id });
    return <section className="health-journal" aria-label="나의 건강">
        <header className="work-bar hj-bar">
            <h1 className="work-title">나의 건강</h1>
            <div className="hj-days">
                <button type="button" aria-label="이전 날짜" disabled={saving} onClick={() => changeDay(shiftScheduleDate(date, -1))}><Icon name="prev"/></button>
                <label><Icon name="calendar"/>{dayLabel(date)}
                    <input type="date" aria-label="기록 날짜" value={date} max={today} disabled={saving} onChange={e => changeDay(e.target.value)}/>
                </label>
                <button type="button" aria-label="다음 날짜" disabled={date >= today || saving} onClick={() => changeDay(shiftScheduleDate(date, 1))}><Icon name="next"/></button>
                <button className="work-button" disabled={date === today || saving} onClick={() => changeDay(today)}>오늘</button>
            </div>
            <button className="work-button hj-preferences" disabled={disabled} onClick={() => setEditor({ date, input: null })}>
                <Icon name="settings"/>목표 설정
            </button>
        </header>
        <div className="hj-scroll" key={date}>
            {error ? <div className="hj-message" role="alert">{error}<button className="work-button" onClick={retry}>다시 시도</button></div>
            : loading ? <div className="hj-message" role="status">건강 기록을 불러오고 있어요.</div>
            : <div className="hj-body">
                <div className="hj-summary">
                    <WaterTracker settings={settings} total={totals.water} disabled={disabled} isToday={date === today}
                        add={ml => void add({kind:'water', time: clock(), ml})}
                        custom={() => open({kind:'water', time: clock(), ml: settings.cupMl})}/>
                    <div className="hj-routines">
                        <section>
                            <div className="hj-row">
                                <h2 className="hj-coffee-ink"><Icon name="coffee"/>커피</h2>
                                <strong>{totals.cups}잔 · {amount(totals.coffee)} mL</strong>
                            </div>
                            <p>카페인 약 <b>{amount(totals.caffeine)} mg</b></p>
                            <div className="hj-coffee-actions">
                                <button className="work-button" disabled={disabled} onClick={() => void add({...coffee, time: clock()})}
                                    title={coffee.name + ' ' + coffee.ml + ' mL · 약 ' + coffee.caffeine + ' mg'}>
                                    <Icon name="plus"/>브레빌 {coffee.shots}샷 · {amount(coffee.ml)} mL
                                </button>
                                <button className="work-button" disabled={disabled} onClick={() => open({...coffee, name:'아메리카노', time:clock()})}>다른 커피</button>
                            </div>
                        </section>
                        <section>
                            <div className="hj-row">
                                <h2 className="hj-exercise-ink"><Icon name="exercise"/>운동</h2>
                                <strong>{totals.minutes}분</strong>
                            </div>
                            <div className="hj-row hj-workout">
                                <p>{exercises.length ? [...new Set(exercises.map(a => a.name))].join(' · ') : '운동이나 휴식을 기록해요.'}</p>
                                <button className="work-button" disabled={disabled} onClick={() => open({kind:'exercise',name:'근력 운동',minutes:0,note:'',time:clock()})}>
                                    <Icon name="plus"/>운동 기록
                                </button>
                            </div>
                        </section>
                    </div>
                </div>
                <section className="hj-log">
                    <div className="hj-row">
                        <h2>{date === today ? '오늘의 기록' : dayLabel(date) + ' 기록'}</h2>
                        <span>{entries.length}건</span>
                    </div>
                    {entries.length ? <ul>{entries.map(a =>
                        <RecordRow key={a.id} entry={a} disabled={saving} edit={() => open(a, a.id)} />
                    )}</ul> : <div className="hj-empty">마신 물과 커피, 운동을 기록하면 시간순으로 모여요.</div>}
                </section>
            </div>}
        </div>
        {editor && <HealthEditor edit={editor} settings={settings} busy={saving} onClose={() => setEditor(null)}
            saveEntry={saveEntry} saveSettings={saveSettings} removeEntry={removeEntry}/>}
    </section>;
}
