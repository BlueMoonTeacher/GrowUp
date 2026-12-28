import React, { useEffect, useRef, useState } from 'react';
import { aiModelLabel, formatWon, isOpenAIModel, normalizeAIModel, usageCostUsd } from '../constants/aiModels.js';
import { chartNumbers, compressHealthPhoto, imageTypes, photoFields, readHealthPhoto } from '../services/healthPhoto';
import type { MealInput } from '../utils/healthDaily';
import type { BodyInput } from '../utils/healthLog';
import './HealthDaily.css';

type PhotoProps = {
    value: MealInput | BodyInput;
    onChange: (next: MealInput | BodyInput) => void;
    photo?: string | null;
    onPhoto: (photo: string | null) => void;
    model: string;
    loading: boolean;
    onBusy?: (busy: boolean) => void;
};

function selectedModel(model: string) {
    try { return model && normalizeAIModel(model); }
    catch { return ''; }
}

export function HealthPhoto({ value, photo, onPhoto, onChange, model, loading, onBusy }: PhotoProps) {
    const file = useRef<HTMLInputElement>(null);
    const request = useRef(0);
    const [pending, setPending] = useState<'image' | 'ai'>();
    const [large, setLarge] = useState(false);
    const [confirm, setConfirm] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [review, setReview] = useState<Record<string, string>>();
    const {kind} = value;
    const isChart = kind === 'meal' ? !!value.school : value.source === 'inbody';
    const chart = kind === 'meal' ? '급식표' : '인바디 결과지';
    const label = isChart ? chart : kind === 'meal' ? '식사' : '측정 결과';
    const id = selectedModel(model);
    const provider = isOpenAIModel(id) ? 'OpenAI' : 'Google';
    const cost = usageCostUsd(id, {inputTokens: 2000, outputTokens: 1500});
    const disabled = loading || !!pending;
    const busyRef = useRef(onBusy);
    busyRef.current = onBusy;

    // 교체한 사진이나 이전 계정의 응답이 새 입력창에 남지 않게 한다.
    useEffect(() => {
        setReview(undefined);
        setConfirm(false);
        setMessage('');
        setError('');
        setPending(undefined);
        setLarge(false);
        return () => { request.current++; busyRef.current?.(false); };
    }, [photo, kind, isChart, id]);

    const run = async (mode: 'image'|'ai', image?: File) => {
        if (disabled || (mode === 'ai' && (!confirm || !photo || !isChart || !id))) return;
        const current = ++request.current;
        setPending(mode);
        onBusy?.(true);
        setError('');
        setMessage('');
        setReview(undefined);
        setConfirm(false);
        try {
            if (image) {
                const compressed = await compressHealthPhoto(image);
                if (current === request.current) onPhoto(compressed);
                return;
            }
            if (mode !== 'ai' || !photo) return;
            const result = await readHealthPhoto({kind, model: id, photo, consent: true});
            if (current !== request.current) return;
            if (result.cost != null) setMessage('이번 요청 추정 비용 ' + formatWon(result.cost));
            if (!Object.keys(result.numbers).length) {
                setError('정확히 읽힌 수치가 없어요. 표 한 장만 잘라 올리거나 직접 입력해 주세요.');
                return;
            }
            setReview(Object.fromEntries(Object.entries(result.numbers).map(([key, n]) => [key, String(n)])));
        } catch (err) {
            if (current === request.current) setError(mode === 'image' && err instanceof Error ? err.message :
                '사진에서 수치를 읽지 못했어요. AI 설정과 연결을 확인하거나 직접 입력해 주세요.');
        } finally {
            if (current === request.current) {
                setPending(undefined);
                onBusy?.(false);
            }
        }
    };

    const apply = () => {
        if (!review) return;
        const numbers = chartNumbers(kind, review);
        const filled = Object.values(review).filter(s => s.trim()).length;
        if (!filled || Object.keys(numbers).length !== filled) {
            setError('반영할 항목에 단위를 제외한 숫자만 입력해 주세요. 범위를 벗어난 값은 비워 주세요.');
            return;
        }
        onChange({...value, ...numbers});
        setError('');
        setReview(undefined);
        setMessage('입력란에 반영했어요. 수치를 확인하고 기록을 저장해 주세요.');
    };
    if (kind === 'meal' && ['결식','미기록'].includes(value.status)) return null;
    return <div className="hj-wide hd-photo">
        <input type="file" hidden ref={file} accept={imageTypes.join(',')} aria-label={label + ' 사진 선택'}
            disabled={disabled} onChange={e => {
                const image = e.target.files?.[0];
                e.target.value = '';
                if (image) void run('image', image);
            }}/>
        <div className="hd-photo-actions">
            <button type="button" className="work-button" disabled={disabled} onClick={() => file.current?.click()}>
                {pending === 'image' ? '사진 준비 중' : loading ? '사진 불러오는 중' : label + (photo ? ' 사진 교체' : ' 사진 첨부')}
            </button>
            {photo && <button type="button" className="work-button" disabled={disabled} onClick={() => onPhoto(null)}>사진 빼기</button>}
        </div>
        {photo && <>
            <button type="button" className="hd-preview" aria-expanded={large} onClick={() => setLarge(!large)}>
                <img src={photo} alt={label + ' 첨부 사진'}/>
                <span>{large ? '사진 접기' : '크게 보기'}</span>
            </button>
            <p>사진은 기록을 저장할 때 내 계정에 함께 저장해요.</p>
            {isChart && !confirm && !review && <button className="work-button" type="button" disabled={disabled || !id}
                onClick={() => {setConfirm(true); setError(''); setMessage('');}}>
                {pending === 'ai' ? '수치 읽는 중' : 'AI로 ' + chart + ' 수치 읽기'}
            </button>}
            {isChart && !id && <p>사진에서 수치를 읽으려면 AI 설정에서 일정 분석 모델과 API 키를 확인해 주세요.</p>}
            {isChart && confirm && <div className="hd-photo-step">
                <strong>{provider}에 {chart} 사진을 보낼까요?</strong>
                <p>이 사진 한 장과 수치를 읽는 지시문을 {aiModelLabel(id)} 모델로 보냅니다. 학생 정보와 이름, 연락처, 식별번호 등을 가린 사진인지 확인해 주세요.</p>
                <p>API 사용료가 발생할 수 있어요. 예상 비용은 {formatWon(cost)}입니다. 입력 2,000토큰과 출력 1,500토큰을 가정한 금액으로 실제 비용과 다를 수 있어요.</p>
                <div className="hd-photo-actions">
                    <button type="button" className="work-button" onClick={() => setConfirm(false)}>취소</button>
                    <button type="button" className="work-primary" disabled={disabled} onClick={() => void run('ai')}>전송에 동의하고 읽기</button>
                </div>
            </div>}
            {isChart && review && <div className="hd-photo-step">
                <strong>사진과 수치를 대조해 주세요.</strong>
                <p>잘못 읽은 숫자는 고치고, 기존 입력값을 유지할 항목은 비워 두세요.</p>
                <div className="hj-fields">
                    {Object.entries(review).map(([key, s]) => <label key={key} className="hj-field">
                        {(photoFields[kind] as Record<string, string>)[key]}
                        <input type="text" inputMode="decimal" value={s} maxLength={12}
                            onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
                            onChange={e => setReview({...review, [key]: e.target.value})}/>
                    </label>)}
                </div>
                <div className="hd-photo-actions">
                    <button type="button" className="work-button" onClick={() => {setReview(undefined); setError('');}}>취소</button>
                    <button type="button" className="work-primary" onClick={apply}>입력란에 반영</button>
                </div>
            </div>}
        </>}
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
    </div>;
}
