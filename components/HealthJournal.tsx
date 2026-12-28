import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useModal } from '../context/ModalContext';
import { auth, firestore } from '../firebase';
import { useHealthLog } from '../hooks/useHealthLog';
import {
    goalsAt,
    hippoMessage,
    seoulDate,
    seoulTime,
    shiftDay,
    healthTags,
    type HealthEntry,
    type HealthInput,
    type HealthSettings,
} from '../utils/healthLog';
import {
    conditions,
    defaultDaily,
    foodPresets,
    mealSummary,
    mealTotals,
    proteinProgress,
    sleepMinutes,
    type CoffeeInput,
} from '../utils/healthDaily';
import { exerciseHasWork, exerciseStats } from '../utils/healthExercise';
import HealthExport from './HealthExport';
import { bodyLine, duration, healthDay, summarizePeriod, valueText, type Metric } from '../utils/healthReports';
import { isScheduleDate } from '../utils/scheduleRange';
import HealthEditor, { HealthDialog, PainAdvice, type HealthEdit } from './HealthEditor';
import { CopyRecords, PainReport, WeeklyReport } from './HealthReports';
import BodyReport from './HealthBodyReport';
import { ExerciseJournal } from './HealthExercise';
import HealthSymbol from './HealthSymbol';
import HealthInbodyImport from './HealthInbodyImport';
import { FoodLibrary } from './HealthDaily';
import { LunchSettings, useSchoolLunch, type LunchSchool } from './HealthLunch';
import { schoolLunchId, type SchoolLunch } from '../utils/healthLunch';
import './HealthJournal.css';

const paths = {
    copy: 'M8 7h12v14H8ZM16 4V2H4v15h1',
    edit: 'm15 5 4 4M4 16 17 3a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1Z',
    plus: 'M5 12h14M12 5v14',
    prev: 'm15 5-7 7 7 7',
    next: 'm9 5 7 7-7 7',
    calendar: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18',
    settings:
        'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
};
function Icon({ name }: { name: keyof typeof paths }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 24 24" className="hj-icon">
            <path
                d={paths[name]}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}

const amount = (n: number) => n.toLocaleString('ko-KR');
const clock = seoulTime;
const dayLabel = (date: string) =>
    new Date(date + 'T12:00:00').toLocaleDateString('ko-KR', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        weekday: 'short',
    });

function useToday() {
    const [today, setToday] = useState(() => seoulDate());
    useEffect(() => {
        const refresh = () => setToday(seoulDate());
        const timer = window.setInterval(refresh, 30000);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, []);
    return today;
}

function WaterTracker({
    total,
    settings,
    disabled,
    add,
    custom,
    drinks,
    last,
    other,
}: {
    total: number;
    settings: HealthSettings;
    disabled: boolean;
    add: (ml: number) => void;
    custom: () => void;
    drinks?: number;
    last?: string;
    other: () => void;
}) {
    const goal = settings.waterGoal;
    const active = !settings.disabled.includes('waterGoal');
    const percent = total >= goal ? 100 : total ? Math.min(99, Math.max(1, Math.round((total / goal) * 100))) : 0;
    const caption = active ? hippoMessage(percent) : '마신 물을 기록해요.';
    const secondMl = settings.cupMl === 500 ? 250 : 500;
    return (
        <section className="hj-water" aria-label="물 마시기" data-complete={active && total >= goal}>
            <div className="hj-water-info">
                <h2>
                    <HealthSymbol name="water" />
                    마신 물{!last && <small>미기록</small>}
                </h2>
                <div className="hj-water-total">
                    <strong>{amount(total)}</strong>
                    {active && ' / ' + amount(goal)} mL
                </div>
                {active && (
                    <div className="hj-level">
                        <progress value={Math.min(total, goal)} max={goal} aria-label="물 목표 달성률" />
                        <b>{percent}%</b>
                    </div>
                )}
                <p aria-live="polite">{caption}</p>
                <div className="hj-fluid">
                    전체 음료 <b>{valueText(drinks, ' mL')}</b>
                    {last && <span>마지막 물 {last}</span>}
                </div>
            </div>
            <div className="hj-pond">
                <img
                    key={total}
                    className="hj-hippo"
                    src="/health-hippo.png"
                    alt="물컵을 든 새싹 하마"
                    width="1300"
                    height="1210"
                />
                {active && total >= goal && (
                    <svg aria-hidden="true" className="hj-sparkles" viewBox="0 0 200 180">
                        <path d="M24 30Q26 45 38 47Q26 49 24 64Q22 49 10 47Q22 45 24 30ZM166 8Q168 21 178 23Q168 25 166 38Q164 25 154 23Q164 21 166 8ZM183 54Q184 61 191 62Q184 63 183 70Q182 63 175 62Q182 61 183 54Z" />
                    </svg>
                )}
            </div>
            <div className="hj-water-actions">
                {[settings.cupMl, secondMl].map((ml) => (
                    <button
                        key={ml}
                        className="work-button"
                        disabled={disabled}
                        onClick={() => add(ml)}
                        aria-label={'물 ' + ml + 'mL 추가'}
                    >
                        <Icon name="plus" />
                        {amount(ml)} mL
                    </button>
                ))}
                <button className="work-button" disabled={disabled} onClick={custom} aria-label="물 직접 입력">
                    직접 입력
                </button>
                <button className="work-button" disabled={disabled} onClick={other}>
                    다른 음료
                </button>
            </div>
        </section>
    );
}

function display(entry: HealthEntry) {
    switch (entry.kind) {
        case 'water':
            return ['물', '', amount(entry.ml) + ' mL'];
        case 'coffee':
            return [
                entry.name,
                entry.caffeine == null
                    ? '카페인 미기록'
                    : (entry.shots ? entry.shots + '샷 · ' : '') + '카페인 약 ' + amount(entry.caffeine) + ' mg',
                entry.ml + ' mL',
            ];
        case 'meal':
            return [
                entry.meal + ' · ' + (entry.name || entry.status),
                mealSummary(entry),
                entry.school ? (entry.ratio ?? 100) + '%' : '',
            ];
        case 'sleep':
            return ['수면 및 컨디션', entry.condition ? conditions[entry.condition - 1] : '', duration(sleepMinutes(entry))];
        case 'pain':
            return [
                entry.area,
                [entry.timing, ...(entry.situations || [])].filter(Boolean).join(' · '),
                entry.score + '/10',
            ];
        case 'alcohol':
            return [entry.name, entry.note, entry.ml ? entry.ml + (entry.beerMl || 0) + ' mL' : ''];
        case 'body':
            return [entry.source === 'scale' ? '일반 체중계' : '인바디', bodyLine(entry), ''];
        case 'exercise': {
            const stats = exerciseStats(entry);
            return [
                entry.otherName || entry.name,
                entry.note,
                !exerciseHasWork(entry)
                    ? '예정'
                    : stats.minutes
                      ? duration(stats.minutes)
                      : stats.sets
                        ? stats.sets + '세트'
                        : '',
            ];
        }
    }
}
function RecordRow({ entry, edit, disabled }: { entry: HealthEntry; edit: () => void; disabled: boolean }) {
    const [name, desc, value] = display(entry);
    return (
        <li>
            <button
                className="hj-record"
                disabled={disabled}
                onClick={edit}
                aria-label={[entry.time, name, value, '수정'].join(' ')}
            >
                <time dateTime={entry.date + 'T' + entry.time + '+09:00'}>{entry.time}</time>
                <span className={'hj-kind hj-' + entry.kind + '-ink'}>
                    <HealthSymbol name={entry.kind} />
                </span>
                <span className="hj-description">
                    <strong>{name}</strong>
                    {desc && <span>{desc}</span>}
                </span>
                <strong>{value}</strong>
                <Icon name="edit" />
            </button>
        </li>
    );
}

type Plan = { id: string; date: string; time: string; tag: string; done: boolean };
function usePlans(uid: string, date: string, active: boolean) {
    const [plans, setPlans] = useState<Plan[]>([]);
    useEffect(() => {
        setPlans([]);
        if (!active || auth.currentUser?.uid !== uid) return;
        return firestore
            .collection('users')
            .doc(uid)
            .collection('schedules')
            .where('date', '>=', date)
            .where('date', '<=', shiftDay(date, 6))
            .onSnapshot(
                (snap) => {
                    if (auth.currentUser?.uid !== uid) return;
                    setPlans(
                        snap.docs
                            .flatMap((doc) => {
                                const { healthTag: tag, date, time, isCompleted: done } = doc.data();
                                return healthTags.includes(tag) ? [{ id: doc.id, date, time, tag, done }] : [];
                            })
                            .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
                    );
                },
                () => setPlans([])
            );
    }, [uid, date, active]);
    return active ? plans : [];
}

function readDraft(key: string): HealthEdit | null {
    try {
        const value = JSON.parse(sessionStorage.getItem(key) || 'null');
        return value?.input?.kind === 'exercise' && typeof value.input.name === 'string' && isScheduleDate(value.date)
            ? value
            : null;
    } catch {
        return null;
    }
}
const tabs = ['오늘', '주간 리포트', '운동 일지', '체성분 변화', '통증 기록'];
export default function HealthJournal({ uid, imageModel, school }: { uid: string; imageModel: string; school: LunchSchool }) {
    const today = useToday();
    const [picked, setPicked] = useState('');
    const date = picked || today;
    const [tab, setTab] = useState(0);
    const [editor, setEditor] = useState<HealthEdit | null>(null);
    const [foods, setFoods] = useState(false);
    const [foodLibrary, setFoodLibrary] = useState(false);
    const [lunchSettings, setLunchSettings] = useState(false);
    const [importing, setImporting] = useState(false);
    const [imported, setImported] = useState<{ metric: Metric; at: number }>();
    const [copy, setCopy] = useState(false);
    const draftKey = 'growup.health.exercise.' + uid;
    const [draft, setDraft] = useState(() => readDraft(draftKey));
    const [exporting, setExporting] = useState(false);
    const { entries, settings, history, commit, saveSettings, loading, saving, error, retry, loadPhoto, ensureRange, importInbody,
        lunchExcluded, lunchBlocked, recordSchoolLunch, excludeSchoolLunch } =
        useHealthLog(uid, date, tab === 1);
    const plans = usePlans(uid, date, settings.calendar);
    const { showToast } = useModal();
    const day = useMemo(() => healthDay(date, entries), [date, entries]);
    const goals = goalsAt(settings, date);
    const recent = useMemo(() => summarizePeriod(history, settings, shiftDay(date, -6), date), [date, history, settings]);
    const disabled = saving || loading || !!error;
    const can = (key: string) => !goals.disabled.includes(key);
    const visible = (key: string) => !settings.hidden.includes(key);
    const sleep = entries.find((e) => e.kind === 'sleep');
    const pain = entries.filter((e) => e.kind === 'pain');
    const meals = entries.filter((e) => e.kind === 'meal');
    const coffee: CoffeeInput = {
        kind: 'coffee',
        time: clock(),
        name: '브레빌 아메리카노',
        ml: settings.coffeeMl,
        shots: settings.shots,
        caffeine: settings.shots * settings.mgPerShot,
    };
    const lunchEntry = meals.find(e => e.meal === '점심');
    const savedLunch = meals.find(e => e.id === schoolLunchId(date) && e.meal === '점심' && e.school);
    const lunch = useSchoolLunch(tab === 0 && visible('meals') && !loading && !error &&
        !lunchEntry && !lunchExcluded && !lunchBlocked ? date : '', settings, school);
    const menu = lunch.meal;
    const pendingLunch = !!menu && date === today;
    const attemptedLunch = useRef<SchoolLunch | undefined>(undefined);
    const [failedLunch, setFailedLunch] = useState<SchoolLunch>();
    const lunchSaveFailed = pendingLunch && failedLunch === menu;
    let lunchPlaceholder = '미기록';
    if (lunchExcluded) lunchPlaceholder = '급식 제외';
    else if (pendingLunch && !lunchSaveFailed) lunchPlaceholder = '자동 기록 중';
    else if (menu && !pendingLunch) lunchPlaceholder = '섭취량 선택';
    useEffect(() => {
        if (!pendingLunch || disabled || editor || lunchSettings || foodLibrary || foods || attemptedLunch.current === menu) return;
        attemptedLunch.current = menu;
        recordSchoolLunch(menu).catch(() => setFailedLunch(menu));
    }, [menu, pendingLunch, disabled, editor, lunchSettings, foodLibrary, foods, recordSchoolLunch]);
    const toggleLunch = async (excluded: boolean) => {
        try {
            await excludeSchoolLunch(excluded);
            showToast(excluded ? '이날의 급식을 합계에서 뺐어요.' : '급식을 다시 기록했어요.', 1500);
        } catch {
            showToast('급식을 변경하지 못했어요. 점심 기록과 연결을 확인해 주세요.');
        }
    };
    const newMeal = (meal?: string) => {
        const blank = defaultDaily('meal', clock());
        setEditor({date, input: {...blank, meal: meal || blank.meal}, autoLunch: true});
    };
    const water = day.water ?? 0;
    const protein = day.protein;
    const proteinStatus = can('proteinGoal') ? proteinProgress(protein, goals.proteinGoal) : null;
    const lastQuick = useRef({ at: 0, key: '' });
    const onDraft = (value: HealthEdit | null) => {
        setDraft(value);
        try {
            if (value) sessionStorage.setItem(draftKey, JSON.stringify(value));
            else sessionStorage.removeItem(draftKey);
            return true;
        } catch {
            return false;
        }
    };
    useEffect(() => {
        if (!settings.reminder || tab !== 0 || date !== today || disabled || (can('waterGoal') && water >= goals.waterGoal))
            return;
        const timer = window.setInterval(() => {
            if (document.visibilityState === 'visible' && !document.querySelector('dialog[open]'))
                showToast('하마와 함께 물 한 잔 마실 시간이에요.');
        }, settings.reminder * 60000);
        return () => window.clearInterval(timer);
    }, [settings.reminder, water, tab, date, today, disabled, goals.waterGoal, settings.disabled]);
    const changeDay = (value: string) => {
        if (isScheduleDate(value) && value <= today) {
            if (value !== date) setImported(undefined);
            setPicked(value === today ? '' : value);
        }
    };
    const quick = async (input: HealthInput) => {
        const key = JSON.stringify({ ...input, time: undefined, date });
        if (disabled || (lastQuick.current.key === key && Date.now() - lastQuick.current.at < 550)) return;
        lastQuick.current = { at: Date.now(), key };
        try {
            await commit({ date, input: { ...input, time: clock() } });
            showToast(
                (input.kind === 'water' ? '물 ' + input.ml + ' mL'
                    : input.kind === 'meal' && input.school ? '학교 급식'
                    : 'name' in input ? input.name : '건강 기록') +
                    ' 저장했어요.',
                1500
            );
        } catch {
            showToast('저장하지 못했어요. 연결을 확인해 주세요.');
        }
    };
    const open = (input: HealthInput, id?: string, at = date, plan?: string) => {
        if (input.kind === 'exercise' && draft && (draft.id !== id || (plan && draft.scheduleId !== plan))) {
            showToast('작성 중인 운동을 먼저 저장하거나 작성을 취소해 주세요.');
            return;
        }
        const scheduleId = plan || (id && history.find((e) => e.id === id && e.date === at)?.scheduleId);
        if (input.kind === 'exercise' && draft) {
            setEditor(draft);
            return;
        }
        setEditor({ input, id, date: at, originalDate: id ? at : undefined, scheduleId });
    };
    const workout = (name = '헬스', minutes = 0) => ({ kind: 'exercise' as const, name, minutes, note: '', time: clock() });
    const report = { date, history, settings, open };
    const close = () => setEditor(null);
    const content = tab === 0 || tab === 1;
    return (
        <section className="health-journal" aria-label="나의 건강">
            <header className="work-bar hj-bar">
                <h1 className="work-title">나의 건강</h1>
                <div className="hj-days">
                    <button
                        aria-label={tab === 1 ? '이전 주' : '이전 날짜'}
                        disabled={saving}
                        onClick={() => changeDay(shiftDay(date, tab === 1 ? -7 : -1))}
                    >
                        <Icon name="prev" />
                    </button>
                    <label>
                        <Icon name="calendar" />
                        {dayLabel(date)}
                        <input
                            type="date"
                            aria-label="기록 날짜"
                            value={date}
                            max={today}
                            disabled={saving}
                            onChange={(e) => changeDay(e.target.value)}
                        />
                    </label>
                    <button
                        aria-label={tab === 1 ? '다음 주' : '다음 날짜'}
                        disabled={date >= today || saving}
                        onClick={() =>
                            changeDay(shiftDay(date, tab === 1 ? 7 : 1) > today ? today : shiftDay(date, tab === 1 ? 7 : 1))
                        }
                    >
                        <Icon name="next" />
                    </button>
                    <button className="work-button" disabled={date === today || saving} onClick={() => changeDay(today)}>
                        오늘
                    </button>
                </div>
                {content && (
                    <button
                        className="work-button hj-mobile-copy"
                        disabled={disabled}
                        aria-label="건강 기록 복사"
                        onClick={() => setCopy(true)}
                    >
                        <Icon name="copy" />
                        복사
                    </button>
                )}
                <button
                    className="work-button hj-preferences"
                    disabled={disabled}
                    onClick={() => setEditor({ date, input: null })}
                >
                    <Icon name="settings" />
                    목표 설정
                </button>
            </header>
            <nav className="hj-nav" aria-label="건강 메뉴">
                <div>
                    {tabs.map((title, i) => (
                        <button key={title} aria-current={tab === i ? 'page' : undefined} onClick={() => {
                            if (i !== 3) setImported(undefined);
                            setTab(i);
                        }}>
                            {title}
                        </button>
                    ))}
                    {content && (
                        <button className="hj-copy" disabled={disabled} onClick={() => setCopy(true)}>
                            <Icon name="copy" />
                            건강 기록 복사
                        </button>
                    )}
                </div>
            </nav>
            <div className="hj-scroll" key={tab + '-' + date}>
                {error ? (
                    <div className="hj-message" role="alert">
                        {error}
                        <button className="work-button" onClick={retry}>
                            다시 시도
                        </button>
                    </div>
                ) : loading ? (
                    <div className="hj-message" role="status">
                        건강 기록을 불러오고 있어요.
                    </div>
                ) : (
                    <div className="hj-body">
                        {draft && (tab === 0 || tab === 2) && (
                            <div className="hj-row hj-panel">
                                <span>
                                    {draft.date} · {draft.input?.kind === 'exercise' && draft.input.name} 작성 중
                                </span>
                                <button className="work-button" onClick={() => setEditor(draft)}>
                                    운동 이어쓰기
                                </button>
                            </div>
                        )}
                        {tab === 1 ? (
                            <WeeklyReport {...report} />
                        ) : tab === 2 ? (
                            <ExerciseJournal {...report} />
                        ) : tab === 3 ? (
                            <BodyReport {...report} key={imported?.at} initialMetric={imported?.metric}
                                onImport={() => setImporting(true)} busy={saving} saveSettings={saveSettings} />
                        ) : tab === 4 ? (
                            <PainReport {...report} />
                        ) : (
                            <>
                                <div className="hj-summary">
                                    <WaterTracker
                                        settings={goals}
                                        total={water}
                                        disabled={disabled}
                                        drinks={day.beverages}
                                        last={entries.find((e) => e.kind === 'water')?.time}
                                        add={(ml) => quick({ kind: 'water', time: clock(), ml })}
                                        custom={() => open({ kind: 'water', time: clock(), ml: settings.cupMl })}
                                        other={() =>
                                            open({
                                                ...coffee,
                                                name: '차',
                                                ml: 250,
                                                caffeine: undefined,
                                                shots: 0,
                                                nonCoffee: true,
                                            })
                                        }
                                    />
                                    <div className="hj-routines">
                                        <section>
                                            <div className="hj-row">
                                                <h2 className="hj-coffee-ink">
                                                    <HealthSymbol name="coffee" />
                                                    커피
                                                </h2>
                                                <strong>
                                                    {day.cups ? day.cups + '잔 · ' + amount(day.coffee) + ' mL' : '미기록'}
                                                </strong>
                                            </div>
                                            <p>
                                                카페인{' '}
                                                {day.caffeine == null ? (
                                                    '미기록'
                                                ) : (
                                                    <>
                                                        약 <b>{amount(day.caffeine)} mg</b>
                                                    </>
                                                )}
                                                {can('caffeineGoal') && ' / ' + goals.caffeineGoal + ' mg'}
                                                {day.lastCaffeine && ' · 마지막 ' + day.lastCaffeine}
                                            </p>
                                            {can('caffeineGoal') && day.caffeine >= goals.caffeineGoal && (
                                                <p>
                                                    설정한 카페인 목표에 도달했어요. 다음 한 잔은 디카페인이나 물도 좋아요.
                                                </p>
                                            )}
                                            <div className="hj-coffee-actions">
                                                <button
                                                    className="work-button"
                                                    disabled={disabled}
                                                    onClick={() => quick(coffee)}
                                                    title={coffee.name + ' · 카페인 약 ' + coffee.caffeine + ' mg'}
                                                >
                                                    <Icon name="plus" />
                                                    브레빌 {coffee.shots}샷 · {amount(coffee.ml)} mL
                                                </button>
                                                <button
                                                    className="work-button"
                                                    disabled={disabled}
                                                    onClick={() => open({ ...coffee, name: '아메리카노' })}
                                                >
                                                    다른 커피
                                                </button>
                                                {settings.favorites
                                                    .filter((f) => f.kind === 'coffee')
                                                    .slice(0, 2)
                                                    .map((f) => (
                                                        <button
                                                            className="work-button"
                                                            key={f.name}
                                                            disabled={disabled}
                                                            onClick={() => quick(f)}
                                                        >
                                                            {f.name}
                                                        </button>
                                                    ))}
                                            </div>
                                        </section>
                                        <section>
                                            <div className="hj-row">
                                                <h2 className="hj-exercise-ink">
                                                    <HealthSymbol name="exercise" />
                                                    운동 및 활동
                                                </h2>
                                                <strong>
                                                    {day.exercise.length
                                                        ? day.exercise.map((e) => e.name).join(' · ')
                                                        : '미기록'}
                                                </strong>
                                            </div>
                                            <div className="hj-row hj-workout">
                                                <button
                                                    className="work-button"
                                                    disabled={disabled}
                                                    onClick={() => open(workout())}
                                                >
                                                    <Icon name="plus" />
                                                    운동 기록
                                                </button>
                                                <button
                                                    className="work-button"
                                                    disabled={disabled}
                                                    onClick={() => quick(workout('농구 지도', 40))}
                                                >
                                                    농구 지도 40분
                                                </button>
                                                {day.activities.some((x) => x.minutes > 0) && (
                                                    <strong>
                                                        {duration(day.activities.reduce((n, x) => n + x.minutes, 0))}
                                                    </strong>
                                                )}
                                            </div>
                                        </section>
                                    </div>
                                </div>
                                <div className="hj-grid">
                                    {visible('protein') && (
                                        <section className="hj-panel hj-quick hj-protein">
                                            <div className="hj-row">
                                                <h2>
                                                    <HealthSymbol name="protein" />
                                                    오늘의 단백질
                                                </h2>
                                                <strong>
                                                    {protein == null ? '미기록' : protein.toLocaleString('ko-KR') + 'g'}
                                                    {proteinStatus && ' / ' + goals.proteinGoal + 'g'}
                                                </strong>
                                            </div>
                                            {proteinStatus && (
                                                <>
                                                    <div className="hj-level">
                                                        <progress
                                                            max={goals.proteinGoal}
                                                            value={protein ?? 0}
                                                            aria-label="단백질 달성률"
                                                        />
                                                        <b>{proteinStatus.percent}</b>
                                                    </div>
                                                    <p aria-live="polite" className={protein == null ? undefined : 'hj-protein-target'}>
                                                        {proteinStatus.caption}
                                                    </p>
                                                </>
                                            )}
                                            <div className="hj-actions">
                                                <button
                                                    className="work-button"
                                                    disabled={disabled}
                                                    onClick={() => quick(foodPresets[0])}
                                                >
                                                    <Icon name="plus" />
                                                    테이크핏 24g
                                                </button>
                                                <button
                                                    className="work-button"
                                                    disabled={disabled}
                                                    onClick={() => quick(foodPresets[2])}
                                                >
                                                    <Icon name="plus" />
                                                    달걀 2개
                                                </button>
                                                <button
                                                    className="work-button"
                                                    disabled={disabled}
                                                    onClick={() => setFoods(true)}
                                                >
                                                    다른 음식
                                                </button>
                                                <button
                                                    className="work-button"
                                                    disabled={disabled}
                                                    onClick={() => open(defaultDaily('meal', clock()))}
                                                >
                                                    직접 입력
                                                </button>
                                                {settings.favorites
                                                    .filter((f) => f.kind === 'meal')
                                                    .slice(0, 2)
                                                    .map((f) => (
                                                        <button
                                                            className="work-button"
                                                            key={f.name}
                                                            disabled={disabled}
                                                            onClick={() => quick(f)}
                                                        >
                                                            {f.name}
                                                        </button>
                                                    ))}
                                            </div>
                                        </section>
                                    )}
                                    {visible('meals') && (
                                        <section className="hj-panel hj-quick">
                                            <div className="hj-row">
                                                <h2>
                                                    <HealthSymbol name="meal" />
                                                    오늘의 식사
                                                </h2>
                                                {day.kcal != null && <span>기록된 식사 기준 {amount(day.kcal)} kcal</span>}
                                            </div>
                                            <div className="hj-meal-list">
                                                {['아침', '점심', '저녁'].map((meal) => {
                                                    const item = meals.find((e) => e.meal === meal);
                                                    const schoolProtein = item?.school ? mealTotals(item).protein : undefined;
                                                    const placeholder = meal === '점심' ? lunchPlaceholder : '미기록';
                                                    return (
                                                        <button
                                                            key={meal}
                                                            disabled={disabled}
                                                            onClick={() => item ? open(item, item.id) : newMeal(meal)}
                                                        >
                                                            {meal}{(item?.school || (meal === '점심' && menu)) && <small>학교 급식</small>}
                                                            <span title={item?.name}>
                                                                {schoolProtein != null
                                                                    ? '단백질 ' + valueText(schoolProtein, 'g')
                                                                    : item?.name || item?.status || placeholder}
                                                            </span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                            {savedLunch && <div className="hj-school-lunch">
                                                <button className="hj-lunch-info" disabled={disabled}
                                                    onClick={() => open(savedLunch, savedLunch.id)}>
                                                    <b>학교 급식 · {valueText((savedLunch.quantity ?? 1) * (savedLunch.ratio ?? 100) / 100, '인분')}
                                                        {savedLunch.createdAt === savedLunch.updatedAt ? ' 자동 기록' : ' 기록'}</b>
                                                    <span>{savedLunch.name}</span>
                                                </button>
                                                <button className="work-button" disabled={disabled}
                                                    onClick={() => void toggleLunch(true)}>급식 빼기</button>
                                            </div>}
                                            {lunchExcluded && !lunchEntry && <div className="hj-school-lunch hj-lunch-excluded">
                                                <p>이날은 급식을 합계에서 뺐어요.</p>
                                                <button className="work-button" disabled={disabled}
                                                    onClick={() => void toggleLunch(false)}>다시 넣기</button>
                                            </div>}
                                            {lunchSaveFailed && <p role="status">
                                                급식을 저장하지 못했어요.{' '}
                                                <button className="hj-text" disabled={disabled} onClick={lunch.retry}>다시 시도</button>
                                            </p>}
                                            {menu && !pendingLunch && <div className="hj-school-lunch">
                                                <button className="hj-lunch-info" disabled={disabled} onClick={() => newMeal('점심')}>
                                                    <b>급식 1인분 · {menu.protein == null ? '단백질 정보 없음' : '단백질 ' + valueText(menu.protein, 'g')}</b>
                                                    <span>{menu.name}</span>
                                                </button>
                                                <button className="work-button" disabled={disabled}
                                                    onClick={() => void quick({ ...defaultDaily('meal', clock()), ...menu,
                                                        meal: '점심', school: true, ratio: 100 })}>
                                                    1인분 기록
                                                </button>
                                            </div>}
                                            {lunch.status === 'loading' && <p role="status">학교 급식을 불러오고 있어요.</p>}
                                            {lunch.status === 'error' && <p role="status">급식표를 불러오지 못했어요.{' '}
                                                <button className="hj-text" onClick={lunch.retry}>다시 시도</button></p>}
                                            {lunch.status === 'unconfigured' && <p>설정의 ‘학교·학급’에서 학교를 선택하면 급식을 불러올 수 있어요.</p>}
                                            <div className="hj-actions">
                                                <button
                                                    className="work-button"
                                                    disabled={disabled}
                                                    onClick={() => newMeal()}
                                                >
                                                    <Icon name="plus" />
                                                    식사 기록
                                                </button>
                                                <button className="work-button" disabled={disabled} onClick={() => setFoodLibrary(true)}>
                                                    자주 먹는 음식
                                                </button>
                                                <button className="hj-text hj-lunch-button" disabled={disabled} onClick={() => setLunchSettings(true)}>
                                                    점심 설정
                                                </button>
                                            </div>
                                        </section>
                                    )}
                                    {visible('sleep') && (
                                        <section className="hj-panel hj-quick">
                                            <div className="hj-row">
                                                <h2>
                                                    <HealthSymbol name="sleep" />
                                                    수면 및 컨디션
                                                </h2>
                                                <strong>{duration(day.sleep)}</strong>
                                            </div>
                                            <p>
                                                {day.condition ? conditions[day.condition - 1] : '컨디션 미기록'}
                                                {can('sleepGoal') && ' · 수면 목표 ' + duration(goals.sleepGoal)}
                                            </p>
                                            <div className="hj-actions">
                                                <button
                                                    className="work-button"
                                                    disabled={disabled}
                                                    onClick={() => open(sleep || defaultDaily('sleep', clock()), sleep?.id)}
                                                >
                                                    {sleep ? <Icon name="edit" /> : <Icon name="plus" />}수면 기록
                                                    {sleep ? ' 수정' : ''}
                                                </button>
                                                {!sleep &&
                                                    ['좋음', '보통', '피곤함'].map((s) => (
                                                        <button
                                                            className="work-button"
                                                            key={s}
                                                            disabled={disabled}
                                                            onClick={() =>
                                                                quick({
                                                                    ...defaultDaily('sleep', clock()),
                                                                    condition: conditions.indexOf(s) + 1,
                                                                })
                                                            }
                                                        >
                                                            {s}
                                                        </button>
                                                    ))}
                                            </div>
                                        </section>
                                    )}
                                    {visible('pain') && (
                                        <section className="hj-panel hj-quick">
                                            <div className="hj-row">
                                                <h2>
                                                    <HealthSymbol name="pain" />
                                                    통증 및 회복
                                                </h2>
                                                <button
                                                    className="hj-text"
                                                    disabled={disabled}
                                                    onClick={() => open(defaultDaily('pain', clock()))}
                                                >
                                                    <Icon name="plus" />
                                                    통증 기록
                                                </button>
                                            </div>
                                            <div className="hj-meal-list">
                                                {settings.painAreas.map((area) => {
                                                    const item = pain.find((e) => e.area === area);
                                                    return (
                                                        <button
                                                            key={area}
                                                            disabled={disabled}
                                                            onClick={() => open({ ...defaultDaily('pain', clock()), area })}
                                                        >
                                                            {area}
                                                            <span>{item ? item.score + ' / 10' : '미기록'}</span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                            {pain.some((e) => e.symptoms?.length) && (
                                                <PainAdvice signs={pain.flatMap((e) => e.symptoms || [])} />
                                            )}
                                        </section>
                                    )}
                                </div>
                                {!!plans.length && (
                                    <section className="hj-panel hj-quick">
                                        <h2>
                                            <Icon name="calendar" />
                                            개인 건강 일정
                                        </h2>
                                        {plans.map((p) => {
                                            const existing = history.find((row) => row.scheduleId === p.id);
                                            return (
                                                <div className="hj-row" key={p.id}>
                                                    <span>
                                                        {p.date.slice(5)}　{p.time}　{p.tag} {p.done ? '완료' : '예정'}
                                                    </span>
                                                    {['헬스', '배구', '농구 지도', '휴식 예정'].includes(p.tag) &&
                                                        p.date <= today && (
                                                            <button
                                                                className="work-button"
                                                                disabled={disabled}
                                                                onClick={() =>
                                                                    open(
                                                                        existing ||
                                                                            workout(p.tag === '휴식 예정' ? '휴식' : p.tag),
                                                                        existing?.id,
                                                                        existing?.date || p.date,
                                                                        p.id
                                                                    )
                                                                }
                                                            >
                                                                {existing ? '기록 보기' : '운동 기록'}
                                                            </button>
                                                        )}
                                                </div>
                                            );
                                        })}
                                    </section>
                                )}
                                <section className="hj-panel hj-quick">
                                    <div className="hj-row">
                                        <h2>{date === today ? '오늘의 건강 요약' : '건강 요약'}</h2>
                                        <button className="hj-text" onClick={() => setTab(1)}>
                                            주간 리포트
                                            <Icon name="next" />
                                        </button>
                                    </div>
                                    <p>
                                        {entries.length
                                            ? [
                                                  '순수 물 ' + valueText(day.water, ' mL'),
                                                  '전체 음료 ' + valueText(day.beverages, ' mL'),
                                                  '단백질 ' + valueText(protein, 'g'),
                                                  '수면 ' + duration(day.sleep),
                                              ].join('　·　')
                                            : '기록한 항목을 모아 보여드려요.'}
                                    </p>
                                    <details>
                                        <summary>최근 7일 평균과 목표 달성</summary>
                                        <p>
                                            순수 물 {valueText(recent.water.mean, ' mL')} · {recent.water.count}일 기록
                                            {recent.waterHits != null && ' · ' + recent.waterHits + '일 달성'}
                                        </p>
                                        <p>
                                            단백질 {valueText(recent.protein.mean, 'g')} · {recent.protein.count}일 기록
                                            {recent.proteinHits != null && ' · ' + recent.proteinHits + '일 달성'}
                                        </p>
                                    </details>
                                    {entries.some((e) => e.kind === 'water') && (
                                        <details>
                                            <summary>시간대별 물 섭취량</summary>
                                            <div className="hj-water-hours">
                                                {[0, 6, 12, 18].map((from) => {
                                                    const period = entries
                                                        .filter((e) => e.kind === 'water')
                                                        .filter(
                                                            (e) =>
                                                                Number(e.time.slice(0, 2)) >= from &&
                                                                Number(e.time.slice(0, 2)) < from + 6
                                                        );
                                                    return (
                                                        <div key={from}>
                                                            {from}시~{from + 6}시
                                                            <strong>
                                                                {period.length
                                                                    ? amount(period.reduce((sum, e) => sum + e.ml, 0)) +
                                                                      ' mL'
                                                                    : '미기록'}
                                                            </strong>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </details>
                                    )}
                                </section>
                                <section className="hj-log">
                                    <div className="hj-row">
                                        <h2>{date === today ? '오늘의 기록' : dayLabel(date) + ' 기록'}</h2>
                                        <div className="hj-actions">
                                            {visible('alcohol') && (
                                                <button className="hj-text" disabled={disabled} onClick={() => {
                                                    const sober = entries.find(e => e.kind === 'alcohol' && e.name === '금주');
                                                    open(sober || defaultDaily('alcohol', clock()), sober?.id);
                                                }}>
                                                    <Icon name="plus" /> 음주 기록
                                                </button>
                                            )}
                                            <span>{entries.length}건</span>
                                        </div>
                                    </div>
                                    {entries.length ? (
                                        <ul>
                                            {entries.map((a) => (
                                                <RecordRow
                                                    key={a.id}
                                                    entry={a}
                                                    disabled={saving}
                                                    edit={() => open(a, a.id)}
                                                />
                                            ))}
                                        </ul>
                                    ) : (
                                        <div className="hj-empty">기록을 추가하면 시간순으로 모여요.</div>
                                    )}
                                </section>
                            </>
                        )}
                        {content && (
                            <div className="hj-bottom">
                                <button className="work-primary" onClick={() => setCopy(true)}>
                                    <Icon name="copy" />
                                    건강 기록 복사
                                </button>
                                <button className="work-button" onClick={() => setExporting(true)}>
                                    건강 데이터 내보내기
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>
            {editor && (
                <HealthEditor
                    edit={editor}
                    school={school}
                    lunchPreview={lunchExcluded || lunchBlocked ? { ...lunch, date } : lunch}
                    settings={settings}
                    history={history}
                    imageModel={imageModel}
                    busy={saving}
                    onClose={close}
                    onSaved={(day) => {
                        // Editing a past measurement in place keeps the report date and filters.
                        if (tab !== 3 || day !== editor.originalDate) changeDay(day);
                        close();
                        showToast('건강 기록을 반영했어요.', 1500);
                    }}
                    commit={commit}
                    saveSettings={saveSettings}
                    onDraft={onDraft}
                    loadPhoto={loadPhoto}
                />
            )}
            {importing && (
                <HealthInbodyImport history={history} onImport={importInbody} onClose={() => setImporting(false)}
                    onSaved={(count, metric) => {
                        setImporting(false);
                        setPicked('');
                        setImported({ metric, at: Date.now() });
                        showToast(count ? '인바디 ' + count + '건을 등록했어요.' : '이미 등록한 측정값이에요.');
                    }}/>
            )}
            {lunchSettings && (
                <HealthDialog title="점심 설정" onClose={() => setLunchSettings(false)} busy={saving}>
                    <LunchSettings settings={settings} busy={saving} onSave={saveSettings} onClose={() => setLunchSettings(false)} />
                </HealthDialog>
            )}
            {foodLibrary && (
                <HealthDialog title="자주 먹는 음식" onClose={() => setFoodLibrary(false)} busy={saving}>
                    <FoodLibrary settings={settings} busy={saving} onSave={saveSettings} onClose={() => setFoodLibrary(false)}
                        onLog={item => { setFoodLibrary(false); void quick(item); }} />
                </HealthDialog>
            )}
            {foods && (
                <HealthDialog title="단백질 빠른 기록" onClose={() => setFoods(false)} busy={saving}>
                    <div className="hj-food-list">
                        <button className="hj-text" onClick={() => {setFoods(false);setFoodLibrary(true);}}>자주 먹는 음식 등록·관리</button>
                        <p>음식을 누르면 바로 기록돼요. 양이나 끼니는 기록에서 수정할 수 있어요.</p>
                        {[...settings.favorites.filter((f) => f.kind === 'meal'), ...foodPresets].map((food, i) => (
                            <button
                                className="hj-row"
                                key={i}
                                disabled={disabled}
                                onClick={() => {
                                    setFoods(false);
                                    if (food.school && food.protein == null) open({ ...food, time: clock() });
                                    else void quick(food);
                                }}
                            >
                                <span>{food.name}</span>
                                <b>{food.protein == null ? '입력하기' : '약 ' + valueText(mealTotals(food).protein, 'g')}</b>
                            </button>
                        ))}
                    </div>
                </HealthDialog>
            )}
            {copy && (
                <HealthDialog title="건강 기록 복사" large onClose={() => setCopy(false)}>
                    <CopyRecords
                        {...report}
                        today={today}
                        ensureRange={ensureRange}
                        mode={tab === 1 ? 'week' : date === today ? 'today' : 'range'}
                        onClose={() => setCopy(false)}
                    />
                </HealthDialog>
            )}
            {exporting && (
                <HealthExport
                    {...report}
                    today={today}
                    ensureRange={ensureRange}
                    loadPhoto={loadPhoto}
                    onClose={() => setExporting(false)}
                />
            )}
        </section>
    );
}
