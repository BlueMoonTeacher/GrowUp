import React, { useMemo, useState } from 'react';
import { seoulTime, type HealthEntry, type HealthSettings } from '../utils/healthLog';
import {
    alcoholGrams, alcoholPresets, coffeePresets, conditions, foodPresets, mealStates,
    mealSummary, mealTypes, muscleAreas, painAreas, painSigns, painSituations, painTimes,
    readDaily, sleepMinutes, sleepSigns,
    type AlcoholInput, type CoffeeInput, type DailyInput, type MealInput, type PainInput, type SleepInput,
} from '../utils/healthDaily';
import type { LunchResult } from './HealthLunch';
import './HealthDaily.css';

type Props = {
    value: DailyInput;
    onChange: (next: DailyInput) => void;
    history: HealthEntry[];
    settings: HealthSettings;
    onSettings: (patch: Partial<HealthSettings>) => Promise<void>;
    photo?: React.ReactNode;
    lunch?: LunchResult;
};

function Amount({ label, value, change, min = 0, max, required = false }: {
    label: string; value?: number; change: (next: number | undefined) => void;
    min?: number; max?: number; required?: boolean;
}) {
    return <label className="hj-field">{label}
        <input type="number" inputMode="decimal" step="any" required={required} min={min} max={max}
            value={Number.isFinite(value) ? value : ''} placeholder={required ? '' : '선택'}
            onChange={e => change(e.target.value === '' ? undefined : e.target.valueAsNumber)}/>
    </label>;
}

function Choices({label, options, value, change, compact}: {
    label: string; options: string[]; value?: string | string[]; change: (next: string) => void; compact?: boolean;
}) {
    return <div className="hj-wide hd-options" role="group" aria-label={label}>
        <span>{label}</span>
        <div className={'hj-picks' + (compact ? ' hd-scores' : '')}>
            {options.map(item => <button key={item} type="button"
                aria-pressed={Array.isArray(value) ? value.includes(item) : item === value}
                onClick={() => change(item)}>{item}</button>)}
        </div>
    </div>;
}

function Time({ label, value, change }: { label: string; value?: string; change: (s?: string) => void }) {
    return <label className="hj-field">{label}<input type="time" value={value ?? ''}
        onChange={e => change(e.target.value || undefined)}/></label>;
}

const toggle = (items: string[] = [], key: string) =>
    items.includes(key) ? items.filter(x => x !== key) : [...items, key];

type Preset = CoffeeInput | MealInput;
const cleanFavorite = (item: Preset) =>
    item.name.trim() ? readDaily({ ...item, time: '00:00', note: undefined }) : undefined;

function Favorite({value, settings, onSettings}: Pick<Props, 'settings' | 'onSettings'> & { value: Preset }) {
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(false);
    const [message, setMessage] = useState('');
    const [removing, setRemoving] = useState('');
    const favorites = settings.favorites ?? [];
    const same = (item: DailyInput) => item.kind === value.kind && item.name === value.name.trim();
    const exists = favorites.some(same);
    const candidate = cleanFavorite(value);
    const save = async (remove: boolean) => {
        if (saving) return;
        setSaving(true);
        setError(false);
        setMessage('');
        try {
            const rest = favorites.filter(item => !same(item));
            await onSettings({favorites: remove || !candidate ? rest : [candidate, ...rest]});
            setRemoving('');
            setMessage(remove ? '즐겨찾기에서 뺐어요.' : '즐겨찾기에 저장했어요. 기록을 남기려면 저장하기를 눌러 주세요.');
        } catch {
            setError(true);
        } finally {
            setSaving(false);
        }
    };
    return <div className="hj-wide hd-favorite">
        {exists && removing === value.name ? <>
            <p>즐겨찾기에서 뺄까요? 이전 기록은 유지돼요.</p>
            <button type="button" disabled={saving} onClick={() => setRemoving('')}>돌아가기</button>
            <button type="button" className="work-button" disabled={saving} onClick={() => void save(true)}>해제하기</button>
        </> : <>
            <button type="button" className="work-button" disabled={saving || !candidate} onClick={() => void save(false)}>
                {saving ? '저장 중' : exists ? '즐겨찾기 변경' : '즐겨찾기에 추가'}
            </button>
            {exists && <button type="button" disabled={saving} onClick={() => { setRemoving(value.name); setMessage(''); }}>즐겨찾기 해제</button>}
        </>}
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">즐겨찾기를 바꾸지 못했어요. 다시 시도해 주세요.</p>}
    </div>;
}

function Presets({ value, onChange, settings, history }: Pick<Props, 'settings'|'history'|'onChange'> & { value: Preset }) {
    const favorites = (settings.favorites ?? []).filter((x): x is Preset => x.kind === value.kind);
    const recent = useMemo(() => {
        const recent: MealInput[] = [];
        if (value.kind !== 'meal') return recent;
        const meals = history.filter(item => item.kind === 'meal' && item.name)
            .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
        for (const item of meals) {
            if (item.kind !== 'meal' || recent.some(v => v.name === item.name)) continue;
            const meal = readDaily({...item, note: undefined});
            if (meal?.kind === 'meal') recent.push(meal);
            if (recent.length === 6) break;
        }
        return recent;
    }, [history, value.kind]);
    const options = (items: Preset[]) => <div className="hj-picks">
        {items.map(item => <button type="button" key={item.name} aria-pressed={item.name === value.name}
            onClick={() => onChange(item.kind === 'meal' && value.kind === 'meal'
                ? {...item, meal: item.school ? item.meal : value.meal, time: value.time, note: value.note,
                    status: value.status === '간단하게 먹음' ? value.status : item.status}
                : {...item, time: value.time})}>{item.name}</button>)}
    </div>;
    if (value.kind === 'coffee') {
        const presets = coffeePresets.map(item => item.name.startsWith('브레빌')
            ? {...item, caffeine: settings.mgPerShot * item.shots, ml: settings.coffeeMl}
            : item.nonCoffee ? {...item,caffeine:undefined}:item);
        presets.push({kind:'coffee',name:'차',nonCoffee:true,shots:0,ml:250,time:value.time},
            {kind:'coffee',name:'기타 무알코올 음료',nonCoffee:true,shots:0,ml:250,time:value.time});
        return <>
            {!!favorites.length && <div className="hj-wide hd-options"><span>즐겨찾기</span>{options(favorites)}</div>}
            <div className="hj-wide hd-options"><span>음료 선택</span>{options(presets)}
                <button className="hd-link" type="button" onClick={() => onChange({
                    ...value, name: '', shots: 0, caffeine: undefined, ml: NaN,
                })}>직접 입력</button>
            </div>
        </>;
    }
    return <>
        {!!favorites.length && <div className="hj-wide hd-options"><span>즐겨찾기</span>{options(favorites)}</div>}
        <details className="hj-wide hd-extra">
            <summary>자주 먹는 음식{recent.length ? ' · 최근 음식' : ''}</summary>
            {recent.length > 0 && <div className="hd-options"><span>최근 음식</span>{options(recent)}</div>}
            <div className="hd-options"><span>기본 음식</span>{options(foodPresets)}</div>
        </details>
    </>;
}

function CoffeeFields({value: v, onChange, settings}: Pick<Props, 'settings'|'onChange'> & {value: CoffeeInput}) {
    return <>
        <label className="hj-field hj-wide">음료 이름
            <input required maxLength={100} value={v.name} onChange={e => onChange({...v, name: e.target.value})}/>
        </label>
        <Choices label="음료 구분" options={['커피', '기타 음료']} value={v.nonCoffee ? '기타 음료' : '커피'}
            change={item => {
                if ((item !== '커피') !== !!v.nonCoffee) onChange({...v, nonCoffee: item !== '커피', shots: 0, caffeine: undefined});
            }}/>
        <Amount label="마신 양 (mL)" value={v.ml} required min={0.1} change={ml => onChange({...v, ml: ml ?? NaN})}/>
        {!v.nonCoffee && <Amount label="에스프레소 (샷)" value={v.shots} required
            change={shots => onChange({...v, shots: shots ?? NaN,
                caffeine: (shots ?? NaN) * (v.name.includes('디카페인') ? 1 : settings.mgPerShot)})}/>}
        <Amount label="카페인 추정량 (mg)" value={v.caffeine} required={!v.nonCoffee} change={caffeine => onChange({...v, caffeine})}/>
        <p className="hj-wide">원두와 추출 방식에 따라 카페인 함량이 달라져요. 제품에 표시된 값이 있으면 바꿔 주세요.</p>
    </>;
}

function MealFields({value: v, onChange, photo, lunch, library = false}: {
    value: MealInput; onChange: (meal: MealInput) => void; photo?: React.ReactNode; library?: boolean;
    lunch?: LunchResult;
}) {
    const totals = mealSummary(v);
    const change = (patch: Partial<MealInput>) => onChange({...v, ...patch});
    const school = !!v.school;
    return <>
        {!library && <>
            <Choices label="끼니" options={mealTypes} value={v.meal} change={meal => change({meal})}/>
            <Choices label="식사 상태" options={mealStates} value={v.status} change={status => change({status})}/>
        </>}
        {(v.status === '결식' || v.status === '미기록') &&
            <p className="hj-wide">이 상태로 저장하면 입력한 음식과 영양 정보, 첨부 사진은 기록에서 빠져요.</p>}
        {v.status !== '결식' && v.status !== '미기록' && <>
            {!library && <div className="hj-wide hj-picks">
                <button type="button" aria-pressed={school} onClick={() => change(school ?
                    {school: false, name: v.name === '학교 급식' ? '' : v.name} :
                    {school: true, name: v.name || '학교 급식', meal: '점심', ratio: v.ratio ?? 100})}>학교 급식</button>
            </div>}
            {lunch && lunch.status !== 'off' && <p className="hj-wide" role="status">
                {lunch.status === 'loading' && '학교 급식을 불러오고 있어요.'}
                {lunch.status === 'ready' && (lunch.meal?.protein == null
                    ? '급식표에 단백질 정보가 없어 직접 입력할 수 있어요.'
                    : '나이스 급식표에서 1인분 영양 정보를 채웠어요.')}
                {lunch.status === 'unconfigured' && '학교를 설정하면 급식표를 불러올 수 있어요.'}
                {lunch.status === 'none' && '이날은 등록된 중식이 없어요.'}
                {lunch.status === 'error' && <>급식표를 불러오지 못했어요.{' '}
                    <button type="button" className="hj-text" onClick={lunch.retry}>다시 시도</button></>}
            </p>}
            <label className="hj-field hj-wide">{school ? '급식 메뉴' : library ? '음식 이름' : '음식 또는 음료 이름'}
                <input value={v.name} required={library || school || v.protein === undefined} maxLength={300}
                    placeholder={school ? '예) 오향장육, 현미밥' : library ? '예) 그릭 요거트' : '음식명 또는 단백질만 적어도 돼요'}
                    onChange={e => change({name: e.target.value})}/>
            </label>
            {!school && <label className="hj-field">{library ? '1회 기준량 (선택)' : '섭취량'}
                <input value={v.amount ?? ''} maxLength={60} placeholder={library ? '예) 1통, 100g' : '예) 밥 반 공기'}
                    onChange={e => change({amount: e.target.value})}/>
            </label>}
            <Amount label={school ? '배식량 (인분)' : library ? '기본 개수 또는 인분' : '개수 또는 인분'}
                value={v.quantity} min={0.01} change={quantity => change({quantity})}/>
            {school && <Choices label="실제 섭취 비율" value={(v.ratio ?? 100) + '%'}
                options={['25%', '50%', '75%', '100%']} change={s => change({ratio: parseInt(s, 10)})}/>}
            {(school || v.ratio !== undefined) && <Amount label="섭취 비율 직접 입력 (%)" max={100}
                value={v.ratio} change={ratio => change({ratio})}/>}
            <p className="hj-wide">{school ? '1인분 영양 정보를 기준으로 먹은 비율만큼 계산해요.' :
                library ? '영양 정보는 1회 기준으로 아는 만큼만 적어 주세요. 기록할 때 기본 개수만큼 곱해요.' :
                '선택한 메뉴 전체가 1인분이에요. 개수를 적으면 그만큼 곱해요.'}</p>
            <Amount label="단백질 (g)" value={v.protein} change={protein => change({protein})}/>
            <Amount label="음료 용량 (mL)" value={v.ml} change={ml => change({ml})}/>
            <details className="hj-wide hd-extra" open={school || (library && [v.kcal, v.carbs, v.fat].some(x => x != null)) || undefined}>
                <summary>칼로리 · 탄수화물 · 지방{library ? ' (선택)' : ''}</summary>
                <div className="hj-fields">
                    <Amount label="칼로리 (kcal)" value={v.kcal} change={kcal => change({kcal})}/>
                    <Amount label="탄수화물 (g)" value={v.carbs} change={carbs => change({carbs})}/>
                    <Amount label="지방 (g)" value={v.fat} change={fat => change({fat})}/>
                </div>
            </details>
            {library && <Choices label="기본 끼니" options={mealTypes} value={v.meal} change={meal => change({meal})}/>}
            {totals && <p className="hj-wide hd-result" aria-live="polite">추정 섭취량　{totals}</p>}
            {photo}
        </>}
    </>;
}

type FoodLibraryProps = {
    settings: HealthSettings;
    busy: boolean;
    onSave: (patch: Partial<HealthSettings>) => Promise<void>;
    onLog: (meal: MealInput) => void;
    onClose: () => void;
};

export function FoodLibrary({settings, busy, onSave, onLog, onClose}: FoodLibraryProps) {
    const [draft, setDraft] = useState<MealInput>();
    const [original, setOriginal] = useState('');
    const [removing, setRemoving] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const favorites = settings.favorites ?? [];
    const meals = favorites.filter((f): f is MealInput => f.kind === 'meal' && !!f.name);
    const suggestions = foodPresets.filter(food => !meals.some(m => m.name === food.name));
    const locked = busy || saving;
    const edit = (value?: MealInput, name = '') => {
        setDraft(value ? {...value, quantity: value.quantity ?? 1} : undefined);
        setOriginal(name);
        setRemoving('');
        setError('');
    };
    const save = async (next: DailyInput[]) => {
        if (locked) return;
        setSaving(true);
        setError('');
        try {
            await onSave({favorites: next});
            edit();
        } catch {
            setError('목록을 저장하지 못했어요. 연결을 확인하고 다시 시도해 주세요.');
        } finally {
            setSaving(false);
        }
    };
    const submit = (event: React.FormEvent) => {
        event.preventDefault();
        if (!draft || locked) return;
        const meal = cleanFavorite(draft);
        if (meal?.kind !== 'meal' || !meal.name) {
            setError('음식 이름과 입력한 양을 확인해 주세요.');
            return;
        }
        if (meals.some(m => m.name === meal.name && m.name !== original)) {
            setError('같은 이름의 음식이 있어요. 다른 이름을 쓰거나 목록에서 기존 음식을 수정해 주세요.');
            return;
        }
        if (original && !meals.some(m => m.name === original)) {
            setError('목록이 바뀌었어요. 돌아가서 다시 확인해 주세요.');
            return;
        }
        void save(original ? favorites.map(f => f.kind === 'meal' && f.name === original ? meal : f) : [meal, ...favorites]);
    };
    if (draft) return <form className="hd-library" onSubmit={submit}>
        <fieldset disabled={locked}>
            <h3>{original ? '음식 수정' : '음식 추가'}</h3>
            <div className="hj-fields hd-fields">
                <MealFields library value={draft} onChange={setDraft}/>
            </div>
            <p>즐겨찾기만 바뀌고 식사 기록은 그대로예요.</p>
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <footer>
            <button className="work-button" type="button" disabled={locked} onClick={() => edit()}>취소</button>
            <button className="work-primary" type="submit" disabled={locked}>{saving ? '저장 중' : original ? '변경 저장' : '즐겨찾기에 추가'}</button>
        </footer>
    </form>;
    return <form className="hd-library" onSubmit={e => e.preventDefault()}>
        <div className="hj-row">
            <h3>내 음식 {meals.length}개</h3>
            <button className="work-primary" type="button" disabled={locked} onClick={() => edit({
                kind: 'meal', time: '00:00', name: '', status: '식사 완료', meal: '간식',
            })}>음식 추가</button>
        </div>
        <p>{meals.length ? '기록하기를 누르면 표시된 양이 식사와 단백질에 함께 반영돼요.' :
            '자주 먹는 음식을 추가하거나 아래 기본 음식에서 골라 보세요. 목록에 넣어도 먹은 것으로 기록되지 않아요.'}</p>
        {!!meals.length && <ul className="hd-foods">
            {meals.map(meal => <li key={meal.name} aria-label={meal.name}>
                <div className="hd-food-description">
                    <strong>{meal.name}</strong>
                    <p>{[meal.meal, (meal.amount || '1인분') + ((meal.quantity ?? 1) !== 1 ? ' × ' + meal.quantity : ''),
                        meal.ratio != null && meal.ratio + '% 섭취'].filter(Boolean).join(' · ')}</p>
                    {mealSummary(meal) && <p>{mealSummary(meal)}</p>}
                </div>
                {removing === meal.name ? <div className="hd-library-actions">
                    <p>목록에서 삭제할까요? 지난 기록은 유지돼요.</p>
                    <button type="button" className="work-button" disabled={locked} onClick={() => setRemoving('')}>취소</button>
                    <button type="button" className="work-button hd-remove" disabled={locked}
                        onClick={() => void save(favorites.filter(f => f.kind !== 'meal' || f.name !== meal.name))}>목록에서 삭제</button>
                </div> : <div className="hd-library-actions">
                    <button type="button" disabled={locked} onClick={() => edit(meal, meal.name)}>수정</button>
                    <button type="button" disabled={locked} onClick={() => {setRemoving(meal.name); setError('');}}>삭제</button>
                    <button type="button" className="work-button" disabled={locked}
                        onClick={() => onLog({...meal, time: seoulTime()})}>기록하기</button>
                </div>}
            </li>)}
        </ul>}
        {error && <p role="alert">{error}</p>}
        {!!suggestions.length && <details className="hd-extra" open={!meals.length || undefined}>
            <summary>기본 음식에서 골라 추가</summary>
            <div className="hj-picks">{suggestions.map(item => <button type="button" key={item.name}
                disabled={locked} onClick={() => edit(item)}>{item.name}</button>)}</div>
        </details>}
        <footer><button type="button" className="work-button" disabled={locked} onClick={onClose}>닫기</button></footer>
    </form>;
}

function SleepFields({ value: v, onChange }: Pick<Props, 'onChange'> & {value: SleepInput}) {
    const duration = sleepMinutes(v);
    return <>
        <Time label="취침 시각" value={v.bed} change={bed => onChange({...v, bed})}/>
        <Time label="기상 시각" value={v.wake} change={wake => onChange({...v, wake, time: wake || v.time})}/>
        <p className="hj-wide hd-result" aria-live="polite">{duration === undefined ? '기상한 날짜에 기록해요.' :
            '야간 수면 ' + Math.floor(duration / 60) + '시간 ' + duration % 60 + '분' +
            (v.bed! > v.wake! ? ' · 전날 취침' : ' · 당일 취침')}</p>
        <Choices label="오늘의 컨디션" options={conditions} value={v.condition && conditions[v.condition - 1]}
            change={s => { const next = conditions.indexOf(s) + 1; onChange({...v, condition: v.condition === next ? undefined : next}); }}/>
        <Choices label="수면 만족도 (5점 만점)" options={['1', '2', '3', '4', '5']} value={v.quality?.toString()} compact
            change={s => onChange({...v, quality: v.quality === +s ? undefined : +s})}/>
        <Amount label="낮잠 (분)" value={v.nap} max={1440} change={nap => onChange({...v, nap})}/>
        <Choices label="몸 상태 (복수 선택)" options={sleepSigns} value={v.symptoms} change={s =>
            onChange({...v, symptoms: toggle(v.symptoms, s)})}/>
        {v.symptoms?.includes('근육통') && <Choices label="근육통 부위" options={muscleAreas} value={v.muscles}
            change={s => onChange({...v, muscles: toggle(v.muscles, s)})}/>}
    </>;
}

function PainFields({value: v, settings, onChange}: Pick<Props, 'settings'|'onChange'> & {value: PainInput}) {
    const areas = [...new Set([...(settings.painAreas ?? []), ...painAreas])];
    const severity = !Number.isFinite(v.score) ? '0점부터 10점까지 선택해 주세요.' :
        v.score === 0 ? '통증 없음' : v.score <= 3 ? '가벼운 통증' : v.score <= 6 ? '중간 정도의 통증' : '심한 통증';
    return <>
        <Choices label="통증 부위" options={areas} value={v.area} change={area => onChange({...v, area})}/>
        <Choices label="통증 정도" options={Array.from({length: 11}, (_, i) => String(i))}
            value={v.score?.toString()} change={s => onChange({...v, score: +s})} compact/>
        <p className="hj-wide hd-result" aria-live="polite">{severity}</p>
        <Choices label="기록 시점" options={painTimes} value={v.timing}
            change={timing => onChange({...v, timing: timing === v.timing ? undefined : timing})}/>
        <Choices label="통증이 나타난 상황 (복수 선택)" options={painSituations} value={v.situations}
            change={s => onChange({...v, situations: toggle(v.situations, s)})}/>
        <Choices label="함께 나타난 증상 (복수 선택)" options={painSigns} value={v.symptoms}
            change={s => onChange({...v, symptoms: toggle(v.symptoms, s)})}/>
        <details className="hj-wide hd-extra" open={!!(v.hospital || v.medication || v.treatment) || undefined}>
            <summary>병원 방문 · 치료 · 복용 약물</summary>
            <div className="hj-fields">
                <div className="hj-picks hj-wide"><button type="button" aria-pressed={!!v.hospital}
                    onClick={() => onChange({...v, hospital: !v.hospital})}>병원 방문</button></div>
                <label className="hj-field">치료 내용<input value={v.treatment ?? ''} maxLength={200}
                    onChange={e => onChange({...v, treatment: e.target.value})}/></label>
                <label className="hj-field">복용 약물<input value={v.medication ?? ''} maxLength={200}
                    onChange={e => onChange({...v, medication: e.target.value})}/></label>
            </div>
        </details>
    </>;
}

function AlcoholFields({value: v, onChange}: Pick<Props, 'onChange'> & {value: AlcoholInput}) {
    const combined = v.name === '소맥';
    const estimated = alcoholGrams(v);
    const change = (patch: Partial<AlcoholInput>) => onChange({...v, ...patch});
    const useUnit = (unit: string, count?: number, unitMl?: number) => {
        const ml = count && unitMl ? Math.round(count * unitMl * 1000) / 1000 : undefined;
        change({unit, count, unitMl, ml});
    };
    const custom = !alcoholPresets.some(p => p.name === v.name && p.name !== '기타');
    return <>
        <Choices label="주종" options={alcoholPresets.map(p => p.name)} value={custom ? '기타' : v.name}
            change={name => {
                if (name !== v.name) onChange({...alcoholPresets.find(p => p.name === name)!, time: v.time, end: v.end, note: v.note});
            }}/>
        {v.name !== '금주' && <>
            {custom && <label className="hj-field hj-wide">기타 주종<input value={v.name} required maxLength={50}
                onChange={e => change({name: e.target.value})}/></label>}
            <p className="hj-wide">용량과 도수는 예시예요. 마신 양과 제품 표시를 확인해 주세요.</p>
            {!combined && <>
                <Choices label="입력 단위" options={['잔', '병', 'mL']} value={v.unit ?? 'mL'} change={unit => {
                    if (unit === v.unit) return;
                    if (unit === 'mL') change({unit: undefined, count: undefined, unitMl: undefined});
                    else useUnit(unit, 1, unit === '병' ? (v.name === '소주' ? 360 : 500) :
                        alcoholPresets.find(p => p.name === v.name)?.unitMl);
                }}/>
                {v.unit && <>
                    <Amount label={'마신 양 (' + v.unit + ')'} min={0.01} value={v.count}
                        change={count => useUnit(v.unit!, count, v.unitMl)}/>
                    <Amount label={'한 ' + v.unit + ' 용량 (mL)'} min={0.1} value={v.unitMl}
                        change={unitMl => useUnit(v.unit!, v.count, unitMl)}/>
                </>}
            </>}
            <Amount label={combined ? '소주 (mL)' : '실제 용량 (mL)'} value={v.ml} min={0.1}
                change={ml => change({ml, unit: undefined, count: undefined, unitMl: undefined})}/>
            <Amount label={combined ? '소주 도수 (%)' : '도수 (%)'} value={v.abv} max={100} change={abv => change({abv})}/>
            {combined && <>
                <Amount label="맥주 (mL)" min={0.1} value={v.beerMl} change={beerMl => change({beerMl})}/>
                <Amount label="맥주 도수 (%)" max={100} value={v.beerAbv} change={beerAbv => change({beerAbv})}/>
            </>}
            <Time label="종료 시각" value={v.end} change={end => change({end})}/>
            {estimated !== undefined && <p className="hj-wide hd-result" aria-live="polite">추정 순수 알코올 {estimated.toFixed(1)}g</p>}
        </>}
    </>;
}

export function DailyFields(props: Props) {
    const {value, onChange} = props;
    const preset = value.kind === 'meal' || value.kind === 'coffee';
    const skipped = value.kind === 'meal' && (value.status === '결식' || value.status === '미기록');
    return <div className="hj-fields hj-wide hd-fields">
        {preset && <Presets {...props} value={value}/>}
        {value.kind === 'coffee' && <CoffeeFields {...props} value={value}/>}
        {value.kind === 'meal' && <MealFields {...props} value={value}/>}
        {value.kind === 'sleep' && <SleepFields {...props} value={value}/>}
        {value.kind === 'pain' && <PainFields {...props} value={value}/>}
        {value.kind === 'alcohol' && <AlcoholFields {...props} value={value}/>}
        {value.kind !== 'coffee' && <label className="hj-field hj-wide">메모 (선택)
            <textarea rows={2} maxLength={1200} value={value.note ?? ''}
                onChange={e => onChange({...value, note: e.target.value})}/>
        </label>}
        {preset && !skipped && <Favorite key={value.name} {...props} value={value}/>}
    </div>;
}
