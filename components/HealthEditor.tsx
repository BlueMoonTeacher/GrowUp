import React, { useEffect, useRef, useState } from 'react';
import type { HealthInput, HealthSettings } from '../utils/healthLog';

export type HealthEdit = { date: string; input: HealthInput | null; id?: string };

interface EditorProps {
    edit: HealthEdit;
    settings: HealthSettings;
    busy: boolean;
    onClose: () => void;
    saveEntry: (input: HealthInput, id?: string) => Promise<void>;
    saveSettings: (settings: HealthSettings) => Promise<void>;
    removeEntry: (id: string) => Promise<void>;
}

function NumberField({ label, name, value, unit, min = 1, max = 9999, onChange }: {
    label: string; name: string; value: number | string; unit: string;
    min?: number; max?: number; onChange?: (value: string) => void;
}) {
    return <label>{label}
        <span className="hj-unit">
            <input type="number" inputMode="numeric" name={name} min={min} max={max} required
                {...(onChange ? {value, onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
                    : {defaultValue: value})}/>
            <span>{unit}</span>
        </span>
    </label>;
}

function Preferences({ value }: { value: HealthSettings }) {
    return <>
        <h3>물 마시기</h3>
        <div className="hj-pair">
            <NumberField label="하루 물 목표" name="waterGoal" value={value.waterGoal} unit="mL"/>
            <NumberField label="내 컵 용량" name="cupMl" value={value.cupMl} unit="mL"/>
        </div>
        <p>물만 목표에 포함해요. 필요한 수분량은 식사와 활동량에 따라 다르니 내게 맞게 조절하세요. <a href="https://www.nhs.uk/live-well/eat-well/food-guidelines-and-food-labels/water-drinks-nutrition/" target="_blank" rel="noopener noreferrer">수분 섭취 안내</a></p>
        <h3>브레빌 아메리카노</h3>
        <div className="hj-pair">
            <NumberField label="한 잔 용량" name="coffeeMl" value={value.coffeeMl} unit="mL"/>
            <NumberField label="에스프레소" name="shots" value={value.shots} unit="샷" max={20}/>
        </div>
        <NumberField label="한 샷당 카페인" name="mgPerShot" value={value.mgPerShot} unit="mg" min={0}/>
        <p>기본값은 한 샷(30 mL)에 약 63 mg이에요. 원두와 추출 방식에 맞춰 바꿀 수 있어요. <a href="https://www.mayoclinic.org/healthy-lifestyle/nutrition-and-healthy-eating/in-depth/caffeine/art-20049372" target="_blank" rel="noopener noreferrer">카페인 함량표</a></p>
    </>;
}

const coffeeNames = ['아메리카노', '라떼', '디카페인'];
const activities = ['근력 운동', '배구', '트레드밀', '걷기', '휴식'];

function EntryFields({ input, settings }: { input: HealthInput; settings: HealthSettings }) {
    const [name, setName] = useState(input.kind === 'water' ? '' : input.name);
    const [caffeine, setCaffeine] = useState(input.kind === 'coffee' ? String(input.caffeine) : '');
    const [shots, setShots] = useState(input.kind === 'coffee' ? String(input.shots) : '');
    const exercise = input.kind === 'exercise';
    const changeShots = (n: string, drink: string) => {
        setShots(n);
        setCaffeine(n === '' ? '' : String(Number(n) * (drink === '디카페인' ? 1 : settings.mgPerShot)));
    };
    return <>
        {input.kind !== 'water' && <>
            <div className="hj-presets" role="group" aria-label={exercise ? '자주 하는 운동' : '커피 종류'}>
                {(exercise ? activities : coffeeNames).map(option => <button type="button" key={option}
                    aria-pressed={name === option} onClick={() => {
                        setName(option);
                        if (!exercise && name !== option) changeShots(shots, option);
                    }}>{option}</button>)}
            </div>
            <label>{exercise ? '운동 이름' : '커피 이름'}
                <input name="name" required maxLength={60} value={name} onChange={e => setName(e.target.value)} />
            </label>
        </>}
        <div className="hj-pair">
            {exercise
                ? name !== '휴식' && <NumberField label="운동 시간" name="minutes" value={input.minutes || ''} unit="분" min={0} max={1440}/>
                : <NumberField label="마신 양" name="ml" value={input.ml} unit="mL"/>}
            <label>기록 시각<input type="time" name="time" required defaultValue={input.time}/></label>
        </div>
        {input.kind === 'coffee' && <>
            <div className="hj-pair">
                <NumberField label="에스프레소" name="shots" value={shots} min={0} max={20} unit="샷" onChange={n => changeShots(n, name)}/>
                <NumberField label="카페인 추정량" name="caffeine" value={caffeine} min={0} unit="mg" onChange={setCaffeine}/>
            </div>
            <p>샷 수를 바꾸면 예상량을 다시 계산해요. 제품에 표시된 값이 있으면 직접 입력하세요.</p>
        </>}
        {exercise && <label>메모 (선택)
            <textarea name="note" rows={3} maxLength={1200} defaultValue={input.note}
                placeholder={name === '휴식' ? '오늘의 컨디션' : name === '배구' ? '포지션, 연습한 동작, 경기 소감' :
                    name === '트레드밀' || name === '걷기' ? '거리, 속도, 경사도' : '예) 랫풀다운 32kg × 12회 × 3세트'}/>
        </label>}
    </>;
}

export default function HealthEditor({ edit, settings, busy, onClose, saveEntry, saveSettings, removeEntry }: EditorProps) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [error, setError] = useState('');
    const [deleting, setDeleting] = useState(false);
    const { input, id } = edit;
    const title = input ? ({water:'물',coffee:'커피',exercise:'운동'}[input.kind] + (id ? ' 기록 수정' : ' 기록')) : '목표 설정';
    useEffect(() => {
        const node = dialog.current!;
        node.showModal();
        return () => node.close();
    }, []);
    const save = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (busy) return;
        const data = new FormData(e.currentTarget);
        const text = (key: string) => String(data.get(key) ?? '').trim();
        const num = (key: string) => Number(text(key));
        const time = text('time');
        const name = text('name');
        setError('');
        try {
            if (deleting && id) await removeEntry(id);
            else if (!input) await saveSettings({waterGoal:num('waterGoal'), cupMl:num('cupMl'),
                coffeeMl:num('coffeeMl'), shots:num('shots'), mgPerShot:num('mgPerShot')});
            else if (input.kind === 'water') await saveEntry({kind:'water', ml:num('ml'), time}, id);
            else if (!name) { setError('이름을 입력해 주세요.'); return; }
            else if (input.kind === 'coffee') await saveEntry({kind:'coffee', name, ml:num('ml'),
                shots:num('shots'), caffeine:num('caffeine'), time}, id);
            else await saveEntry({kind:'exercise', name, minutes:num('minutes'), note:text('note'), time}, id);
            onClose();
        } catch {
            setError('변경하지 못했어요. 연결 상태를 확인하고 다시 시도해 주세요.');
        }
    };
    return <dialog className="hj-editor" ref={dialog} aria-labelledby="hj-title"
        onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}>
        <form onSubmit={save}>
            <header>
                <h2 id="hj-title">{deleting ? '이 기록을 삭제할까요?' : title}</h2>
                <button type="button" aria-label="닫기" disabled={busy} onClick={onClose} autoFocus>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg>
                </button>
            </header>
            <fieldset hidden={deleting} disabled={deleting || busy}>
                {input ? <EntryFields input={input} settings={settings}/> : <Preferences value={settings}/>}
            </fieldset>
            {deleting && input && <p>{edit.date}　{input.time}　{input.kind === 'water' ? '물 ' + input.ml + ' mL' : input.name}</p>}
            {error && <p role="alert">{error}</p>}
            <footer>
                {id && !deleting && <button className="hj-delete" type="button" disabled={busy}
                    onClick={() => {setError(''); setDeleting(true);}}>삭제</button>}
                <button className="work-button" type="button" disabled={busy} onClick={() => {
                    if (deleting) {setError(''); setDeleting(false);} else onClose();
                }}>취소</button>
                <button className="work-primary" type="submit" disabled={busy}>{busy ? '처리 중' : deleting ? '삭제하기' : '저장하기'}</button>
            </footer>
        </form>
    </dialog>;
}
