import React, { useEffect, useRef, useState } from 'react';
import {
    readHealthInput,
    seoulDate,
    type HealthInput,
    type HealthEntry,
    type HealthSettings,
    type BodyInput,
} from '../utils/healthLog';
import { exerciseHasWork } from '../utils/healthExercise';
import { bodyMetrics, metrics } from '../utils/healthReports';
import { DailyFields } from './HealthDaily';
import { useSchoolLunch, type LunchSchool, type LunchResult } from './HealthLunch';
import { isLunchPlaceholder, lunchDraft } from '../utils/healthLunch';
import { ExerciseFields } from './HealthExercise';
import { HealthPhoto } from './HealthPhoto';
import { HealthPreferences } from './HealthPreferences';
import { newHealthEntryId, type EntryChange } from '../hooks/useHealthLog';

export type HealthEdit = {
    date: string;
    input: HealthInput | null;
    id?: string;
    originalDate?: string;
    requestId?: string;
    scheduleId?: string;
    markComplete?: boolean;
    autoLunch?: boolean;
};
export const titles = {
    water: '물',
    coffee: '커피와 음료',
    exercise: '운동',
    meal: '식사와 단백질',
    sleep: '수면 및 컨디션',
    pain: '통증 및 회복',
    alcohol: '음주',
    body: '체성분',
};
type Props = {
    edit: HealthEdit;
    school: LunchSchool;
    lunchPreview: LunchResult;
    settings: HealthSettings;
    history: HealthEntry[];
    imageModel: string;
    busy: boolean;
    onClose: () => void;
    onSaved: (date: string) => void;
    onDraft: (draft: HealthEdit | null) => boolean;
    commit: (change: EntryChange, remove?: boolean) => Promise<void>;
    loadPhoto: (id: string) => Promise<string>;
    saveSettings: (patch: Partial<HealthSettings>) => Promise<void>;
};
export function HealthDialog({
    title,
    children,
    busy,
    onClose,
    large = false,
}: {
    title: string;
    children: React.ReactNode;
    busy?: boolean;
    onClose: () => void;
    large?: boolean;
}) {
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const dialog = ref.current!;
        dialog.showModal();
        const viewport = window.visualViewport;
        if (!viewport || !navigator.maxTouchPoints) return () => dialog.close();

        // iOS 키보드가 열리면 화면에서 실제로 보이는 영역 안에 입력창을 둔다.
        let frame = 0;
        const fit = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                if (!dialog.open || Math.abs(viewport.scale - 1) > 0.01) return;
                dialog.style.setProperty('--hj-view-height', viewport.height + 'px');
                dialog.style.setProperty('--hj-view-top', viewport.offsetTop + 'px');
                const short = viewport.height < 350;
                dialog.toggleAttribute('data-short', short);
                const field = document.activeElement;
                if (!field?.matches('input,textarea,select') || !dialog.contains(field)) return;
                const box = dialog.getBoundingClientRect();
                const rect = field.getBoundingClientRect();
                const height = (selector: string) => dialog.querySelector<HTMLElement>(selector)?.offsetHeight || 0;
                const top = box.top + 8 + (short ? 0 : height('header') + height('.ex-timer'));
                const bottom = box.bottom - 8 - (short ? 0 : height('footer'));
                if (rect.top < top) dialog.scrollTop += rect.top - top;
                else if (rect.bottom > bottom) dialog.scrollTop += Math.min(rect.top - top, rect.bottom - bottom);
            });
        };
        fit();
        viewport.addEventListener('resize', fit);
        viewport.addEventListener('scroll', fit);
        dialog.addEventListener('focusin', fit);
        return () => {
            cancelAnimationFrame(frame);
            viewport.removeEventListener('resize', fit);
            viewport.removeEventListener('scroll', fit);
            dialog.removeEventListener('focusin', fit);
            dialog.close();
        };
    }, []);
    return (
        <dialog
            className={'hj-editor' + (large ? ' hj-large' : '')}
            ref={ref}
            aria-labelledby="hj-title"
            onCancel={(e) => {
                e.preventDefault();
                if (!busy) onClose();
            }}
        >
            <header>
                <h2 id="hj-title">{title}</h2>
                <button type="button" aria-label="닫기" disabled={busy} onClick={onClose} autoFocus>
                    <svg
                        width="22"
                        height="22"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                    >
                        <path d="M5 5l14 14M19 5 5 19" />
                    </svg>
                </button>
            </header>
            {children}
        </dialog>
    );
}
function BodyFields({
    value,
    onChange,
    photo,
}: {
    value: BodyInput;
    onChange: (v: BodyInput) => void;
    photo: React.ReactNode;
}) {
    const change = (patch: Partial<BodyInput>) => onChange({ ...value, ...patch });
    const groups = [['기상 직후'], ['공복'], ['식사 전', '식사 후'], ['운동 전', '운동 후'], ['전날 음주', '전날 금주']];
    const selected = value.conditions || [];
    return (
        <>
            <div className="hj-picks">
                {(['scale', 'inbody'] as const).map((key) => (
                    <button
                        key={key}
                        type="button"
                        aria-pressed={value.source === key}
                        onClick={() => change({ source: key })}
                    >
                        {key === 'scale' ? '일반 체중계' : '인바디'}
                    </button>
                ))}
            </div>
            <div className="hj-fields">
                {metrics
                    .filter((k) => value.source === 'inbody' || k === 'weight' || k === 'waist')
                    .map((k) => {
                        const [title, unit] = bodyMetrics[k];
                        return (
                            <label key={k}>
                                {title}
                                {unit ? ' (' + unit + ')' : ''}
                                <input
                                    type="number"
                                    min={k === 'weight' ? 0.1 : 0}
                                    step="any"
                                    inputMode="decimal"
                                    value={value[k] ?? ''}
                                    onChange={(e) =>
                                        change({ [k]: e.target.value === '' ? undefined : e.target.valueAsNumber })
                                    }
                                />
                            </label>
                        );
                    })}
            </div>
            <h3>측정 환경</h3>
            <div className="hj-picks">
                {groups.map((group) =>
                    group.map((v) => (
                        <button
                            key={v}
                            type="button"
                            aria-pressed={selected.includes(v)}
                            onClick={() =>
                                change({
                                    conditions: selected.includes(v)
                                        ? selected.filter((s) => s !== v)
                                        : [...selected.filter((s) => !group.includes(s)), v],
                                })
                            }
                        >
                            {v}
                        </button>
                    ))
                )}
            </div>
            <label>
                측정 기기 또는 장소
                <input value={value.device ?? ''} maxLength={100} onChange={(e) => change({ device: e.target.value })} />
            </label>
            <label>
                메모
                <textarea
                    rows={2}
                    maxLength={1200}
                    value={value.note ?? ''}
                    onChange={(e) => change({ note: e.target.value })}
                />
            </label>
            {photo}
        </>
    );
}

const problem = {
    water: '마신 양을 확인해 주세요.',
    coffee: '이름과 용량, 카페인 추정량을 확인해 주세요.',
    meal: '음식명과 섭취량을 확인해 주세요.',
    sleep: '수면이나 컨디션을 한 가지 이상 기록해 주세요.',
    pain: '통증 정도를 선택해 주세요. 통증이 없으면 0점을 선택하세요.',
    alcohol: '음주량과 도수를 확인해 주세요.',
    body: '측정값을 하나 이상 입력하고 단위를 확인해 주세요.',
    exercise: '운동 이름과 세트별 입력값을 확인해 주세요.',
};
export function PainAdvice({ signs = [] }: { signs?: string[] }) {
    const urgent =
        signs.some((s) => ['심한 부종', '체중 부하 어려움', '무릎 걸림·잠김', '무릎에 힘 빠짐'].includes(s)) ||
        (signs.includes('열감') && signs.includes('발열'));
    return (
        <p role={urgent ? 'alert' : undefined}>
            {urgent
                ? '이 증상은 신속한 진료가 필요할 수 있어요. 바로 의료진과 상담하세요.'
                : '통증이 계속되거나 심해지면 의료진과 상담하세요.'}{' '}
            <a href="https://www.nhs.uk/symptoms/knee-pain/" rel="noreferrer" target="_blank">
                무릎 통증 안내
            </a>
        </p>
    );
}

export default function HealthEditor({
    edit,
    school,
    lunchPreview,
    settings,
    history,
    busy,
    onClose,
    onSaved,
    onDraft,
    commit,
    saveSettings,
    loadPhoto,
    imageModel,
}: Props) {
    const [draft, setInput] = useState(edit.input);
    const [date, setDate] = useState(edit.date);
    const [autoLunch, setAutoLunch] = useState(!edit.id && (!!edit.autoLunch ||
        (edit.input?.kind === 'meal' && isLunchPlaceholder(edit.input))));
    const eligible = autoLunch && draft?.kind === 'meal' && draft.meal === '점심' &&
        draft.status !== '결식' && draft.status !== '미기록' &&
        !history.some(e => e.date === date && e.kind === 'meal' && e.meal === '점심');
    const otherDate = useSchoolLunch(eligible && lunchPreview.date !== date ? date : '', settings, school);
    const lunch = lunchPreview.date === date ? lunchPreview : otherDate;
    const pendingLunch = eligible && lunch.status === 'loading';
    const input = eligible ? lunchDraft(draft, lunch.meal) : draft;
    const [mark, setMark] = useState(
        edit.markComplete ?? !!(edit.input && 'calendarMark' in edit.input && edit.input.calendarMark)
    );
    const [deleting, setDeleting] = useState(false);
    const [error, setError] = useState('');
    const [draftFailed, setDraftFailed] = useState(false);
    const old = edit.id && history.find((e) => e.id === edit.id && e.date === (edit.originalDate || edit.date));
    const [photo, setPhoto] = useState<string | null>();
    const [stored, setStored] = useState<string>();
    const [reading, setReading] = useState(!!old?.photo);
    const [processing, setProcessing] = useState(false);
    const locked = busy || processing;
    const [requestId] = useState(() => edit.id || edit.requestId || newHealthEntryId());
    useEffect(() => {
        if (!old?.photo) return;
        let active = true;
        loadPhoto(old.id)
            .then((url) => {
                if (active) setStored(url);
            })
            .catch(() => {
                if (active) setError('사진을 불러오지 못했어요. 기존 사진은 그대로 유지해요.');
            })
            .finally(() => {
                if (active) setReading(false);
            });
        return () => {
            active = false;
        };
    }, [edit.id]);
    const change = (next: HealthInput, day = date, complete = mark) => {
        setError('');
        if (next.kind === 'meal' && input?.kind === 'meal' && draft?.kind === 'meal') {
            const edited = (['name', 'amount', 'protein', 'kcal', 'carbs', 'fat', 'ml'] as const)
                .some(key => !Object.is(next[key], input[key]));
            if (input !== draft && !next.school && !edited) {
                // Deselecting the school meal also removes its nutrients.
                next = { ...draft, school: false, name: '', ratio: undefined, quantity: undefined };
                setAutoLunch(false);
            } else if (edited || next.school !== input.school) {
                setAutoLunch(!edit.id && isLunchPlaceholder(next));
            } else if (input !== draft) {
                // Derive the menu again after a date change. Keep only the user's portion and notes.
                next = { kind: 'meal', name: '', time: next.time, meal: next.meal, status: next.status, note: next.note,
                    ...(next.meal === '점심' && day === date
                        ? { ratio: next.ratio, quantity: next.quantity }
                        : {}) };
            }
        }
        setInput(next);
        setDate(day);
        setMark(complete);
        if (next.kind === 'exercise')
            setDraftFailed(
                !onDraft({ ...edit, requestId, date: day, input: next, markComplete: complete })
            );
    };
    if (!input)
        return (
            <HealthDialog title="목표 설정" busy={busy} onClose={onClose}>
                <HealthPreferences
                    settings={settings}
                    busy={busy}
                    onSave={saveSettings}
                    history={history}
                    onClose={onClose}
                />
            </HealthDialog>
        );
    const exercise = input.kind === 'exercise';
    const linked =
        exercise && settings.calendar && exerciseHasWork(input) && ['헬스', '배구', '농구 지도'].includes(input.name);
    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (locked || pendingLunch) return;
        const data = readHealthInput(input);
        if (!deleting && !data) {
            setError(problem[input.kind]);
            return;
        }
        if (
            !deleting &&
            input.kind === 'body' &&
            history.some(
                (row) =>
                    row.kind === 'body' &&
                    row.id !== edit.id &&
                    row.date === date &&
                    row.time === input.time &&
                    row.source === input.source &&
                    metrics.every((key) => row[key] === input[key])
            )
        ) {
            setError('같은 날짜에 동일한 측정값이 있어요. 기존 기록을 확인해 주세요.');
            return;
        }
        if (
            !deleting &&
            input.kind === 'sleep' &&
            history.some((row) => row.kind === 'sleep' && row.id !== edit.id && row.date === date)
        ) {
            setError('그날의 수면 기록이 있어요. 기존 수면 기록을 수정해 주세요.');
            return;
        }
        if (
            !deleting &&
            input.kind === 'alcohol' &&
            history.some(
                (row) =>
                    row.kind === 'alcohol' &&
                    row.id !== edit.id &&
                    row.date === date &&
                    (row.name === '금주' || input.name === '금주')
            )
        ) {
            setError('같은 날의 금주와 음주 기록이 겹쳐요. 기존 기록을 확인해 주세요.');
            return;
        }
        try {
            await commit(
                {
                    input: deleting ? edit.input! : data!,
                    date: deleting ? edit.originalDate || edit.date : date,
                    id: requestId,
                    originalDate: edit.originalDate,
                    photo,
                    scheduleId: edit.scheduleId,
                    markComplete: !!linked && mark,
                },
                deleting
            );
            if (exercise) onDraft(null);
            onSaved(deleting ? edit.originalDate || edit.date : date);
        } catch {
            setError('처리하지 못했어요. 연결 상태와 원본 기록을 확인하고 다시 시도해 주세요.');
        }
    };
    const photoField = (input.kind === 'meal' || input.kind === 'body') && (
        <HealthPhoto
            value={input}
            onChange={change}
            photo={photo === undefined ? stored : photo}
            onPhoto={setPhoto}
            model={imageModel}
            loading={reading}
            onBusy={setProcessing}
        />
    );
    const fields = { history, settings, onSettings: saveSettings, onChange: (v: HealthInput) => change(v) };
    return (
        <HealthDialog
            title={deleting ? '이 기록을 삭제할까요?' : titles[input.kind] + (edit.id ? ' 기록 수정' : ' 기록')}
            onClose={onClose}
            busy={locked}
            large={exercise}
        >
            <form onSubmit={save}>
                <fieldset disabled={locked || deleting} hidden={deleting}>
                    <div className="hj-pair">
                        <label>
                            {input.kind === 'sleep' ? '기상 날짜' : '기록 날짜'}
                            <input
                                type="date"
                                max={seoulDate()}
                                required
                                value={date}
                                onChange={(e) => change(input, e.target.value)}
                            />
                        </label>
                        <label>
                            {exercise || input.kind === 'alcohol' ? '시작 시각' : '기록 시각'}
                            <input
                                type="time"
                                required
                                value={input.time}
                                onChange={(e) => change({ ...input, time: e.target.value })}
                            />
                        </label>
                    </div>
                    {input.kind === 'water' ? (
                        <label>
                            마신 양 (mL)
                            <input
                                type="number"
                                required
                                min={1}
                                max={9999}
                                value={input.ml || ''}
                                onChange={(e) => change({ ...input, ml: Number(e.target.value) })}
                            />
                        </label>
                    ) : input.kind === 'body' ? (
                        <BodyFields value={input} onChange={change} photo={photoField} />
                    ) : input.kind === 'exercise' ? (
                        <ExerciseFields {...fields} value={input} date={date} id={edit.id} />
                    ) : (
                        <DailyFields {...fields} value={input} photo={photoField} lunch={eligible ? lunch : undefined} />
                    )}
                    {input.kind === 'pain' && <PainAdvice signs={input.symptoms} />}
                    {linked && (
                        <label className="hj-check">
                            <input type="checkbox" checked={mark} onChange={(e) => change(input, date, e.target.checked)} />
                            {edit.scheduleId ? '연결된 개인 일정도 완료로 표시' : '개인 캘린더에 운동 완료 표시'}
                        </label>
                    )}
                    {exercise && (
                        <p>
                            {draftFailed
                                ? '이 탭에서 임시 저장할 수 없어요. 창을 닫기 전에 저장해 주세요.'
                                : '변경한 운동은 이 탭에 임시 저장돼요. 닫았다가 이어 쓸 수 있어요.'}
                        </p>
                    )}
                </fieldset>
                {deleting && (
                    <p>
                        {edit.originalDate || edit.date}　{edit.input.time}　{titles[input.kind]}
                        {old?.photo ? ' 및 첨부 사진' : ''}
                    </p>
                )}
                {error && <p role="alert">{error}</p>}
                <footer>
                    {edit.id && !deleting && (
                        <button
                            type="button"
                            className="hj-delete"
                            disabled={locked}
                            onClick={() => {
                                setError('');
                                setDeleting(true);
                            }}
                        >
                            삭제
                        </button>
                    )}
                    <button
                        className="work-button"
                        type="button"
                        disabled={locked}
                        onClick={() => {
                            if (deleting) setDeleting(false);
                            else {
                                if (exercise) onDraft(null);
                                onClose();
                            }
                        }}
                    >
                        {exercise && !deleting ? '작성 취소' : '취소'}
                    </button>
                    <button className="work-primary" type="submit" disabled={locked || pendingLunch}>
                        {busy ? '처리 중' : deleting ? '삭제하기' : '저장하기'}
                    </button>
                </footer>
            </form>
        </HealthDialog>
    );
}
