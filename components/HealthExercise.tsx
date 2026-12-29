import React, { useEffect, useMemo, useState } from 'react';
import { seoulTime, type HealthEntry, type HealthSettings } from '../utils/healthLog';
import { valueText, type Report } from '../utils/healthReports';
import HealthSymbol from './HealthSymbol';
import HealthExerciseSummary from './HealthExerciseSummary';
import {
    activities, cardioSummary, coachingLevels, combinedCardio, conditions, defaultLibrary, elapsedMinutes,
    exerciseHasWork, exerciseStats, exerciseSummary, intensities, modes, plannedMovement,
    plannedSet, positions, regions, rirOptions, setSummary, volleyballSkills,
    type ExerciseInput, type ExerciseLibrary, type ExerciseSet, type Mode, type Movement, type MoveSpec,
} from '../utils/healthExercise';
import './HealthExercise.css';

type Session = ExerciseInput & { id: string; date: string };
type Patch = (changes: Partial<ExerciseInput>) => void;
type ExerciseProps = {
    value: ExerciseInput;
    date?: string;
    id?: string;
    history: HealthEntry[];
    settings: HealthSettings;
    onChange: (next: ExerciseInput) => void;
    onSettings: (patch: Partial<HealthSettings>) => Promise<void>;
};

function sessions(history: HealthEntry[], date?: string): Session[] {
    return history.filter((entry): entry is Session => entry.kind === 'exercise' && (!date || entry.date <= date))
        .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));
}
const without = <T,>(list: T[], index: number) => list.filter((_, i) => i !== index);
const replace = <T,>(list: T[], index: number, value: T) => list.map((item, i) => i === index ? value : item);
function swap<T>(list: T[], index: number, by: number) {
    const copy = list.slice();
    [copy[index], copy[index + by]] = [copy[index + by], copy[index]];
    return copy;
}
const toggle = (list: string[], value: string) => list.includes(value) ? list.filter(s => s !== value) : [...list, value];
const blankMove = (spec: MoveSpec): Movement => ({ ...spec, sets: [{ done: false }] });

function NumberBox({ label, value, onChange, max, min = 0, decimal = false }: {
    label: string; value?: number; onChange: (v?: number) => void; min?: number; max?: number; decimal?: boolean;
}) {
    return <label className="hj-field">{label}
        <input type="number" min={min} max={max} inputMode={decimal ? 'decimal' : 'numeric'}
            step={decimal ? 'any' : 1} value={value ?? ''}
            onChange={e => onChange(e.target.value === '' ? undefined : e.target.valueAsNumber)}/>
    </label>;
}
function Select({ label, value, options, onChange, empty }: {
    label: string; value?: string; options: string[]; onChange: (v: string) => void; empty?: string;
}) {
    return <label className="hj-field">{label}
        <select value={value ?? ''} onChange={e => onChange(e.target.value)}>
            {empty && <option value="">{empty}</option>}
            {options.map(text => <option key={text} value={text}>{text}</option>)}
        </select>
    </label>;
}
function Picks({ title, options, selected, choose }: {
    title: string; options: string[]; selected?: string | string[]; choose: (v: string) => void;
}) {
    return <div className="hj-picks" role="group" aria-label={title}>
        {options.map(option => <button key={option} type="button"
            aria-pressed={Array.isArray(selected) ? selected.includes(option) : selected === option}
            onClick={() => choose(option)}>{option}</button>)}
    </div>;
}
function Note({ label, value, onChange }: { label: string; value?: string; onChange: (v: string) => void }) {
    return <label className="hj-field hj-wide">{label}
        <textarea rows={2} maxLength={1200} value={value ?? ''} onChange={e => onChange(e.target.value)}/>
    </label>;
}

function Volleyball({ value, patch }: { value: ExerciseInput; patch: Patch }) {
    return <>
        <div className="ex-line">
            <strong>9인제 배구</strong>
            <NumberBox label="참여 세트 수" value={value.games} onChange={games => patch({ games })}/>
        </div>
        <div className="ex-stack">
            <span>참여 포지션</span>
            <Picks title="참여 포지션" options={positions} selected={value.positions}
                choose={position => patch({ positions: toggle(value.positions ?? [], position) })}/>
        </div>
        <details className="ex-section">
            <summary>경기력 평가 · 1~5점</summary>
            <p>기록할 항목만 선택하세요. 같은 점수를 다시 누르면 선택이 해제돼요.</p>
            {volleyballSkills.map(skill => <div key={skill} className="ex-rating">
                <span>{skill}</span>
                <Picks title={skill} options={['1','2','3','4','5']} selected={String(value.scores?.[skill])}
                    choose={score => {
                        const scores = { ...value.scores };
                        if (scores[skill] === Number(score)) delete scores[skill];
                        else scores[skill] = Number(score);
                        patch({ scores });
                    }}/>
            </div>)}
        </details>
        <details className="ex-section">
            <summary>점프와 스파이크, 경기 소감</summary>
            <div className="hj-fields">
                <NumberBox label="점프 (약 몇 회)" value={value.jumps} onChange={jumps => patch({ jumps })}/>
                <NumberBox label="스파이크 (회)" value={value.spikes} onChange={spikes => patch({ spikes })}/>
                <NumberBox label="어깨 불편감 (0~10)" max={10} value={value.shoulder} onChange={shoulder => patch({ shoulder })}/>
                <NumberBox label="무릎 불편감 (0~10)" max={10} value={value.knee} onChange={knee => patch({ knee })}/>
                <Note label="오늘 잘된 점" value={value.strengths} onChange={strengths => patch({ strengths })}/>
                <Note label="다음에 보완할 점" value={value.next} onChange={next => patch({ next })}/>
            </div>
        </details>
    </>;
}

function RestTimer() {
    const [until, setUntil] = useState(0);
    const [remaining, setRemaining] = useState(0);
    useEffect(() => {
        if (!until) return;
        const timer = window.setInterval(() => {
            const seconds = Math.max(0, Math.ceil((until - Date.now()) / 1000));
            setRemaining(seconds);
            if (!seconds) window.clearInterval(timer);
        }, 250);
        return () => window.clearInterval(timer);
    }, [until]);
    return <div className="ex-timer">
        <strong aria-live="polite">{!until ? '휴식 타이머' : remaining ? '휴식 중' : '휴식 끝'}</strong>
        {until ? <>
            <span role="timer">{Math.floor(remaining / 60)}분 {remaining % 60}초</span>
            <button type="button" className="ex-link" onClick={() => setUntil(0)}>{remaining ? '중지' : '닫기'}</button>
        </> : [30, 60, 90, 120].map(n => <button type="button" key={n} className="ex-link"
            onClick={() => { setUntil(Date.now() + n * 1000); setRemaining(n); }}>{n}초</button>)}
    </div>;
}

function SetEditor({ set, index, move, update, remove }: {
    set: ExerciseSet; index: number; move: Movement; update: (set: ExerciseSet) => void; remove: () => void;
}) {
    const { mode, name } = move;
    const patch = (change: Partial<ExerciseSet>) => update({ ...set, ...change });
    const cardio = mode === 'cardio';
    const label = (index + 1) + (cardio ? '구간' : '세트');
    return <div className="ex-set" role="group" aria-label={name + ' ' + label} data-done={set.done}>
        <div className="ex-line">
            <strong>{label}</strong>
            <button type="button" className="ex-done" aria-pressed={set.done} aria-label={name + ' ' + label + ' 완료'}
                onClick={() => patch({ done: !set.done })}>
                <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                    <rect x="2" y="2" width="16" height="16" rx="4"/>{set.done && <path d="m5 10 3 3 7-7"/>}
                </svg>
                {set.done ? '완료' : '완료 체크'}
            </button>
            <button type="button" className="ex-link ex-remove" aria-label={name + ' ' + label + ' 삭제'} onClick={remove}>삭제</button>
        </div>
        <div className="ex-nums">
            {cardio ? <>
                <NumberBox label="속도 (km/h)" value={set.speed} decimal onChange={speed => patch({ speed })}/>
                <NumberBox label="경사도 (%)" value={set.incline} min={-100} decimal onChange={incline => patch({ incline })}/>
                <NumberBox label="지속 시간 (분)" value={set.duration} decimal max={1440} onChange={duration => patch({ duration })}/>
                <NumberBox label="기기 거리 (km)" value={set.distance} decimal onChange={distance => patch({ distance })}/>
                <NumberBox label="평균 심박수 (bpm)" value={set.heartRate} onChange={heartRate => patch({ heartRate })}/>
                <Select label="체감 강도" options={intensities} value={set.effort} empty="미기록" onChange={v => patch({ effort: v || undefined })}/>
            </> : mode === 'hold' ?
                <NumberBox label="유지 시간 (초)" value={set.seconds} onChange={seconds => patch({ seconds })}/>
                : mode === 'sides' ? <>
                    <NumberBox label="왼쪽 (회)" value={set.left} onChange={left => patch({ left })}/>
                    <NumberBox label="오른쪽 (회)" value={set.right} onChange={right => patch({ right })}/>
                </> : <>
                    {mode !== 'reps' && <NumberBox label={modes[mode] + ' (kg)'} value={set.kg} decimal onChange={kg => patch({ kg })}/>}
                    <NumberBox label="횟수 (회)" value={set.reps} onChange={reps => patch({ reps })}/>
                </>}
        </div>
        <details>
            <summary>{cardio ? '구간 메모' : (set.rir ? 'RIR ' + set.rir : '운동 강도 (RIR)') + ' · 자세 메모'}{set.note && ' 있음'}</summary>
            {!cardio && <>
                <p>세트를 마치고 몇 회 더 할 수 있었나요?</p>
                <Picks title={label + ' RIR'} options={rirOptions} selected={set.rir}
                    choose={v => patch({ rir: v === set.rir ? undefined : v })}/>
            </>}
            <Note label={cardio ? '메모' : '자세 및 특이사항'} value={set.note} onChange={note => patch({ note })}/>
        </details>
    </div>;
}

function OrderButtons({ label, index, length, by, remove }: {
    label: string; index: number; length: number; by: (n: number) => void; remove: () => void;
}) {
    return <div className="ex-actions">
        {length > 1 && [-1, 1].map(n => <button key={n} type="button" className="ex-link"
            disabled={index + n < 0 || index + n >= length} aria-label={label + (n < 0 ? ' 위로' : ' 아래로')}
            onClick={() => by(n)}>
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8"
                aria-hidden="true" style={{ transform: n === 1 ? 'rotate(180deg)' : undefined }}>
                <path d="m4 12 6-6 6 6"/>
            </svg>
        </button>)}
        <button type="button" className="ex-link ex-remove" aria-label={label + ' 삭제'} onClick={remove}>삭제</button>
    </div>;
}

function MoveEditor({ move, previous, update, order }: {
    move: Movement; previous?: { session: Session; move: Movement }; update: (m: Movement) => void; order: React.ReactNode;
}) {
    const { sets, mode } = move;
    const isCardio = mode === 'cardio';
    const unit = isCardio ? '구간' : '세트';
    const completed = sets.filter(s => s.done).length;
    const updateSets = (items: ExerciseSet[]) => update({ ...move, sets: items });
    const summary = isCardio && cardioSummary(sets);
    return <details className="ex-section ex-move" open>
        <summary>{move.name} <span>{completed}/{sets.length}{unit} 완료</span></summary>
        <div className="ex-line">
            {mode === 'oneHand' || mode === 'bothHands' ?
                <Picks title={move.name + ' 중량 기준'} options={[modes.oneHand, modes.bothHands]} selected={modes[mode]}
                    choose={v => update({ ...move, mode: v === modes.oneHand ? 'oneHand' : 'bothHands' })}/>
                : <span>{move.region} · {modes[mode]}</span>}
            {order}
        </div>
        {mode === 'assist' && <p>보조 중량이 줄어들수록 직접 들어 올리는 무게가 늘어요.</p>}
        {previous && <div className="ex-past">
            <strong>지난 운동 · {previous.session.date} · {previous.move.sets.filter(s => s.done).length}{previous.move.mode === 'cardio' ? '구간' : '세트'}</strong>
            <p>{previous.move.sets.filter(s => s.done).map(s => setSummary(previous.move.mode, s)).join(' / ')}</p>
            {previous.session.note && <p>지난 메모　{previous.session.note}</p>}
            <button className="work-button" type="button" onClick={() => {
                if (sets.some(set => Object.entries(set).some(([key, value]) =>
                    key === 'done' ? value : value !== undefined && value !== '')) &&
                    !window.confirm('입력한 ' + move.name + ' ' + unit + '를 지난 기록으로 바꿀까요?')) return;
                update(plannedMovement(previous.move));
            }}>지난 기록 불러오기</button>
        </div>}
        {sets.map((set, i) => <SetEditor key={i} set={set} index={i} move={move}
            update={next => updateSets(replace(sets, i, next))} remove={() => updateSets(without(sets, i))}/>)}
        <div className="ex-actions">
            <button type="button" className="work-button" onClick={() => updateSets([...sets, { done: false }])}>{unit} 추가</button>
            {!!sets.length && <button type="button" className="work-button" onClick={() =>
                updateSets([...sets, plannedSet(sets[sets.length - 1])])}>이전 {unit} 복사</button>}
        </div>
        {summary && <p>완료한 구간 합계　{summary}</p>}
    </details>;
}

function Library({ library, current, add, save }: {
    library: ExerciseLibrary; current: Movement[]; add: (items: MoveSpec[]) => void;
    save: (library: ExerciseLibrary) => Promise<void>;
}) {
    const { moves, favorites, routines } = library;
    const [filter, setFilter] = useState('');
    const [name, setName] = useState('');
    const [region, setRegion] = useState(regions[0]);
    const [mode, setMode] = useState<Mode>('weight');
    const [routineName, setRoutineName] = useState('');
    const [busy, setBusy] = useState(false);
    const [feedback, setFeedback] = useState('');
    const visible = moves.filter(m => !filter || m.region === filter);
    const favoriteMoves = moves.filter(m => favorites.includes(m.name));
    const persist = async (change: Partial<ExerciseLibrary>, done?: () => void) => {
        if (busy) return;
        setBusy(true);
        setFeedback('');
        try {
            await save({ ...library, ...change });
            done?.();
            setFeedback('운동 목록을 저장했어요.');
        } catch {
            setFeedback('운동 목록을 저장하지 못했어요. 연결을 확인하고 다시 시도하세요.');
        } finally {
            setBusy(false);
        }
    };
    const addMove = () => {
        if (!name.trim()) return;
        if (moves.some(m => m.name === name.trim())) {
            setFeedback('이미 등록한 종목이에요. 다른 이름을 입력하세요.');
            return;
        }
        const item = { name: name.trim(), mode, region };
        void persist({ moves: [...moves, item] }, () => { setName(''); setFilter(''); });
    };
    const saveRoutine = () => {
        if (!routineName.trim() || !current.length) return;
        const index = routines.findIndex(r => r.name === routineName.trim());
        if (index !== -1 && !window.confirm('같은 이름의 루틴을 현재 종목과 순서로 바꿀까요?')) return;
        const item = { name: routineName.trim(), items: current.map(({ name, region, mode }) => ({ name, region, mode })) };
        void persist({ routines: index < 0 ? [...routines, item] : replace(routines, index, item) }, () => setRoutineName(''));
    };
    return <div className="ex-stack">
        {favoriteMoves.length > 0 && <div className="ex-stack">
            <strong>즐겨찾기</strong>
            <div className="ex-actions">
                {favoriteMoves.map(m => <button type="button" key={m.name} className="work-button" onClick={() => add([m])}>{m.name}</button>)}
            </div>
        </div>}
        <div className="ex-line ex-pickers">
            <Select label="부위" value={filter} options={regions} empty="전체" onChange={setFilter}/>
            <Select label="종목 추가" options={visible.map(m => m.name)} empty="운동 선택" value=""
                onChange={name => {
                    const move = moves.find(m => m.name === name);
                    if (move) add([move]);
                }}/>
        </div>
        {(busy || feedback) && <p role="status">{busy ? '저장 중' : feedback}</p>}
        <details className="ex-section">
            <summary>루틴 불러오기 · 저장</summary>
            {routines.map((r, i) => <div className="ex-list-row" key={r.name}>
                <button type="button" className="ex-routine" onClick={event => {
                    add(r.items);
                    setRoutineName(r.name);
                    event.currentTarget.closest('details')?.removeAttribute('open');
                }}>
                    <strong>{r.name}</strong>
                    <span>{r.items.map(m => m.name).join(' · ')}</span>
                </button>
                <button type="button" className="ex-link ex-remove" aria-label={r.name + ' 루틴 삭제'} disabled={busy}
                    onClick={() => window.confirm(r.name + ' 루틴을 삭제할까요?') && void persist({ routines: without(routines, i) })}>삭제</button>
            </div>)}
            <p>루틴을 누르면 종목이 추가돼요. 종목과 순서를 바꾼 뒤 같은 이름으로 저장하면 루틴이 수정돼요.</p>
            <div className="ex-line">
                <label className="hj-field">루틴 이름
                    <input value={routineName} maxLength={60} onChange={e => setRoutineName(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); saveRoutine(); } }}/>
                </label>
                <button type="button" className="work-button" disabled={busy || !current.length || !routineName.trim()}
                    onClick={saveRoutine}>현재 구성 저장</button>
            </div>
        </details>
        <details className="ex-section">
            <summary>종목 등록 · 즐겨찾기 · 순서</summary>
            <div className="hj-fields">
                <label className="hj-field hj-wide">새 운동 이름
                    <input value={name} maxLength={60} onChange={e => setName(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); addMove(); } }}/>
                </label>
                <Select label="부위" value={region} options={regions} onChange={setRegion}/>
                <label className="hj-field">기록 방식
                    <select value={mode} onChange={e => setMode(e.target.value as Mode)}>
                        {Object.entries(modes).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
                    </select>
                </label>
            </div>
            <button type="button" className="work-button" onClick={addMove} disabled={busy || !name.trim()}>종목 등록</button>
            <p>별표를 누르면 즐겨찾기에 추가돼요. 종목을 삭제해도 지난 기록과 저장한 루틴은 그대로 남아요.</p>
            {moves.map((m, i) => <div key={m.name} className="ex-list-row">
                <button type="button" className="ex-star" aria-pressed={favorites.includes(m.name)} disabled={busy}
                    aria-label={m.name + ' 즐겨찾기'} onClick={() => void persist({ favorites: toggle(favorites, m.name) })}>
                    <svg width="19" height="19" viewBox="0 0 24 24" fill={favorites.includes(m.name) ? 'currentColor' : 'none'}
                        stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
                        <path d="m12 2 3 6.3 7 1-5 4.9 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5-4.9 7-1Z"/>
                    </svg>
                    {m.name}
                </button>
                <OrderButtons label={m.name} index={i} length={moves.length}
                    by={n => void persist({ moves: swap(moves, i, n) })}
                    remove={() => window.confirm(m.name + ' 종목을 목록에서 삭제할까요?') &&
                        void persist({ moves: without(moves, i), favorites: favorites.filter(f => f !== m.name) })}/>
            </div>)}
        </details>
    </div>;
}

function Workout({ value, patch, previous, library, save }: {
    value: ExerciseInput; patch: Patch; previous: Session[]; library: ExerciseLibrary; save: (library: ExerciseLibrary) => Promise<void>;
}) {
    const moves = value.moves ?? [];
    const latest = useMemo(() => {
        const map = new Map<string, { session: Session; move: Movement }>();
        for (const session of previous) for (const move of session.moves ?? []) {
            if (!map.has(move.name) && move.sets.some(s => s.done)) map.set(move.name, { session, move });
        }
        return map;
    }, [previous]);
    const previousSession = previous.find(e => e.name === value.name && e.moves?.length && exerciseHasWork(e));
    const cardio = ['걷기', '러닝', '트레드밀'].includes(value.name);
    const interval = value.name === '러닝' ? '트레드밀 러닝' : '트레드밀 걷기';
    const total = combinedCardio(moves);
    return <>
        {cardio && !moves.length &&
            <button type="button" className="work-button" onClick={() => patch({ moves: [
                blankMove({ name: interval, mode: 'cardio', region: '유산소' }),
            ] })}>트레드밀 구간 기록</button>}
        {(!cardio || !!moves.length) && <Library library={library} current={moves}
            add={items => patch({ moves: [...moves, ...items.map(blankMove)] })} save={save}/>}
        {previousSession && !moves.length && <button type="button" className="work-button" onClick={() =>
            patch({ moves: previousSession.moves!.filter(m => m.sets.some(s => s.done)).map(plannedMovement) })}>
            지난 운동 전체 불러오기 · {previousSession.date.slice(5).replace('-', '/')}
        </button>}
        {moves.length > 0 && <>
            <p>완료를 체크한 세트와 구간만 운동량에 포함해요.</p>
            {moves.some(m => m.mode !== 'cardio') && <RestTimer/>}
            {moves.map((move, index) => <MoveEditor key={index + move.name} move={move} previous={latest.get(move.name)}
                update={m => patch({ moves: replace(moves, index, m) })}
                order={<OrderButtons label={move.name} index={index} length={moves.length}
                    by={n => patch({ moves: swap(moves, index, n) })}
                    remove={() => {
                        if (!move.sets.some(s => s.done) || window.confirm(move.name + '의 완료 세트까지 지울까요?'))
                            patch({ moves: without(moves, index) });
                    }}/>}/>)}
            {total && <strong>유산소 합계　{total}</strong>}
        </>}
    </>;
}

export function ExerciseFields({ value, date, id, history, settings, onChange, onSettings }: ExerciseProps) {
    const patch: Patch = fields => onChange({ ...value, ...fields });
    const previous = useMemo(() => sessions(history, date).filter(s =>
        s.id !== id && (s.date !== date || s.time <= value.time)), [history, date, id, value.time]);
    const known = activities.includes(value.name);
    const choice = known ? value.name : value.name === '근력 운동' ? '헬스' : '기타 운동';
    const minutes = value.endTime ? elapsedMinutes(value.time, value.endTime) : value.minutes;
    return <div className="hj-wide ex-fields">
        <Picks title="운동 종류" options={activities} selected={choice}
            choose={name => patch({ name, ...(name === '휴식' ? { endTime: undefined, minutes: 0 } : {}) })}/>
        {choice === '기타 운동' && <label className="hj-field">운동 이름
            <input maxLength={60} value={known ? value.otherName ?? '' : value.name}
                onChange={e => patch({ name: '기타 운동', otherName: e.target.value })}/>
        </label>}
        {choice !== '휴식' && <>
            <div className="hj-fields">
                <NumberBox label="운동 시간 (분)" value={minutes || undefined} max={1440} decimal
                    onChange={n => patch({ minutes: n ?? 0, endTime: undefined })}/>
                <label className="hj-field">또는 종료 시각
                    <input type="time" value={value.endTime ?? ''} onChange={e => patch({
                        endTime: e.target.value || undefined, minutes: e.target.value ? elapsedMinutes(value.time, e.target.value) : 0,
                    })}/>
                </label>
            </div>
            {choice === '농구 지도' ? <>
                <button type="button" className="work-button" onClick={() => patch({ minutes: 40, endTime: undefined })}>농구 지도 40분</button>
                <strong>활동 수준</strong>
                <Picks title="지도 활동 수준" options={coachingLevels} selected={value.coaching}
                    choose={v => patch({ coaching: v === value.coaching ? undefined : v })}/>
            </> : choice === '배구' ? <Volleyball value={value} patch={patch}/> :
                <Workout value={value} patch={patch} previous={previous} library={settings.library ?? defaultLibrary}
                    save={library => onSettings({ library })}/>}
            <details className="ex-section">
                <summary>운동 강도와 전후 컨디션 · 통증</summary>
                <Picks title="운동 강도" options={intensities} selected={value.intensity}
                    choose={v => patch({ intensity: v === value.intensity ? undefined : v })}/>
                <div className="hj-fields">
                    <Select label="운동 전 컨디션" options={conditions} value={value.before} empty="미기록"
                        onChange={v => patch({ before: v || undefined })}/>
                    <Select label="운동 후 컨디션" options={conditions} value={value.after} empty="미기록"
                        onChange={v => patch({ after: v || undefined })}/>
                    <NumberBox label="운동 전 왼쪽 무릎 통증 (0~10)" max={10} value={value.beforePain}
                        onChange={beforePain => patch({ beforePain })}/>
                    <NumberBox label="운동 후 왼쪽 무릎 통증 (0~10)" max={10} value={value.afterPain}
                        onChange={afterPain => patch({ afterPain })}/>
                </div>
            </details>
        </>}
        <Note label={choice === '휴식' ? '휴식 메모' : '운동 메모'} value={value.note} onChange={note => patch({ note })}/>
    </div>;
}

function VolleyballTrend({ records }: { records: Session[] }) {
    const available = volleyballSkills.filter(skill => records.some(e => e.scores?.[skill] !== undefined));
    const [choice, setChoice] = useState('전체 만족도');
    const skill = available.includes(choice) ? choice : available[0];
    const points = records.filter(e => e.scores?.[skill] !== undefined).slice(0, 8).reverse();
    const mean = points.length && points.reduce((sum, e) => sum + e.scores![skill], 0) / points.length;
    return <section className="hj-panel ex-trend" data-empty={!points.length}>
        <div className="ex-line">
            <h2><HealthSymbol name="volleyball"/>배구 경기력 변화</h2>
            {available.length > 0 && <select aria-label="경기력 평가 항목" value={skill} onChange={e => setChoice(e.target.value)}>
                {available.map(name => <option key={name}>{name}</option>)}
            </select>}
        </div>
        {points.length ? <>
            <div className="ej-score">
                <span>최근 {points.length}회 평균</span><strong>{valueText(mean)}<small> / 5점</small></strong>
                <span>최근 평가 <b>{points[points.length - 1].scores![skill]}점</b></span>
            </div>
            <ol className="ej-ratings" aria-label={skill + ' 기록'}>
                {points.map(e => <li key={e.date + e.id}>
                    <time dateTime={e.date + 'T' + e.time} title={e.date}>{e.date.slice(5).replace('-', '.')} <span>{e.time}</span></time>
                    <span aria-hidden="true">
                        {[1, 2, 3, 4, 5].map(n => <i key={n} data-filled={n <= e.scores![skill]}/>)}
                    </span>
                    <strong>{e.scores![skill]}점</strong>
                </li>)}
            </ol>
        </> : <p>배구 기록에서 경기력을 평가하면 항목별 점수 변화를 볼 수 있어요.</p>}
    </section>;
}

function RecordContents({ entry }: { entry: Session }) {
    const moves = entry.moves?.filter(move => move.sets.some(set => set.done));
    if (!moves?.length) return <p>{exerciseSummary(entry)}</p>;
    const cardio = combinedCardio(moves);
    return <>
        <p>{exerciseSummary({ ...entry, minutes: exerciseStats(entry).minutes, moves: undefined })}</p>
        {moves.map((move, index) => {
            const completed = move.sets.filter(set => set.done);
            return <div key={index} className="ej-movement">
                <strong>{move.name}</strong>
                <span>{move.mode === 'cardio' ? cardioSummary(completed) : completed.length + '세트'}</span>
                <ol>{completed.map((set, i) => <li key={i}>
                    <span>{i + 1}{move.mode === 'cardio' ? '구간' : '세트'}</span>
                    <span>{setSummary(move.mode, set)}</span>
                </li>)}</ol>
            </div>;
        })}
        {cardio && <strong>유산소 합계 {cardio}</strong>}
    </>;
}

function ExerciseRecord({ entry, edit }: { entry: Session; edit: () => void }) {
    const { minutes, sets, regions, rest, volleyball, basketball, cardio } = exerciseStats(entry);
    const planned = !exerciseHasWork(entry);
    const icon = rest ? 'rest' : volleyball ? 'volleyball' : basketball ? 'basketball'
        : cardio && !sets ? 'cardio' : 'exercise';
    const detail = volleyball ? entry.positions?.join(' · ') : basketball ? entry.coaching :
        Object.keys(regions).join(' · ') || entry.intensity;
    const amount = !planned && (volleyball && entry.games != null ? entry.games + '세트' : sets ? sets + '세트' : '');
    return <details className="ex-record">
        <summary>
            <time dateTime={entry.date + 'T' + entry.time}>{entry.date.replaceAll('-', '.')}<span>{entry.time}</span></time>
            <HealthSymbol name={icon}/>
            <span className="ej-name">
                <strong>{entry.otherName || entry.name}</strong>
                {detail && <span>{detail}</span>}
            </span>
            <span className="ej-amount">
                {planned ? '예정' : minutes ? <strong>{valueText(minutes, '분')}</strong> : null}
                {amount && <span>{amount}</span>}
            </span>
        </summary>
        <div className="ej-detail">
            <RecordContents entry={entry}/>
            <button type="button" className="work-button" onClick={edit}>기록 수정</button>
        </div>
    </details>;
}

export function ExerciseJournal({ date, history, recent, open }: {
    date: string; history: HealthEntry[]; recent: Report;
    open: (entry: ExerciseInput, id?: string, date?: string) => void;
}) {
    const records = useMemo(() => sessions(history, date), [history, date]);
    const [limit, setLimit] = useState(8);
    const [filter, setFilter] = useState('');
    const names = [...new Set(records.map(e => e.name))];
    const selected = names.includes(filter) ? filter : '';
    const visible = selected ? records.filter(e => e.name === selected) : records;
    const start = (name: string, minutes = 0) => {
        open({ kind: 'exercise', name, minutes, note: '', time: seoulTime() }, undefined, date);
    };
    return <div className="ex-journal">
        <HealthExerciseSummary recent={recent} hasRecords={!!records.length} start={start}/>
        {!!records.length && <section className="hj-panel ex-history">
            <div className="ex-line">
                <h2>운동과 휴식 기록</h2>
                <select aria-label="운동 종류로 보기" value={selected}
                    onChange={e => { setFilter(e.target.value); setLimit(8); }}>
                    <option value="">모든 운동</option>
                    {names.map(name => <option key={name}>{name}</option>)}
                </select>
            </div>
            {visible.slice(0, limit).map(entry =>
                <ExerciseRecord key={entry.date + entry.id} entry={entry} edit={() => open(entry, entry.id, entry.date)}/>
            )}
            {visible.length > limit && <button type="button" className="work-button" onClick={() => setLimit(limit + 8)}>이전 기록 더 보기</button>}
        </section>}
        {!!records.length && <VolleyballTrend records={records.filter(e => e.name === '배구')}/>}
    </div>;
}
