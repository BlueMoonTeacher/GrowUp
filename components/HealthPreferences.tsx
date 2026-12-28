import React, { useState } from 'react';
import { painAreas } from '../utils/healthDaily';
import { goalDefaults, purposes, updateSettings, type HealthEntry, type HealthSettings } from '../utils/healthLog';
import { bodyLine } from '../utils/healthReports';

export const cardNames = {
    protein: '단백질',
    meals: '식사',
    sleep: '수면 및 컨디션',
    pain: '통증 및 회복',
    alcohol: '음주 기록 버튼',
};
const targets = {
    waterGoal: '순수 물 (mL)',
    proteinGoal: '단백질 (g)',
    caffeineGoal: '카페인 상한 (mg)',
    sleepGoal: '수면 (시간, 분)',
    gymGoal: '주간 헬스 (회)',
    volleyballGoal: '주간 배구 (회)',
    minWeight: '체중 하한 (kg)',
    maxWeight: '체중 상한 (kg)',
    muscleGoal: '골격근량 (kg)',
    fatGoal: '체지방률 (%)',
};
const units = {
    height: '키 (cm)',
    cupMl: '내 컵 용량 (mL)',
    coffeeMl: '한 잔 용량 (mL)',
    shots: '에스프레소 (샷)',
    mgPerShot: '한 샷 추정 카페인 (mg)',
};
const toggle = (a: string[], key: string) => (a.includes(key) ? a.filter((v) => v !== key) : [...a, key]);

export function HealthPreferences({
    settings,
    history,
    busy,
    onSave,
    onClose,
}: {
    settings: HealthSettings;
    history: HealthEntry[];
    busy: boolean;
    onSave: (patch: Partial<HealthSettings>) => Promise<void>;
    onClose: () => void;
}) {
    const [value, setValue] = useState(settings);
    const [error, setError] = useState('');
    const [custom, setCustom] = useState('');
    const latest = history.find((row) => row.kind === 'body' && row.source === 'inbody');
    const change = (patch: Partial<HealthSettings>) => setValue((prev) => ({ ...prev, ...patch }));
    const toggleGoal = (key: string) => {
        const keys = ['minWeight', 'maxWeight'].includes(key) ? ['minWeight', 'maxWeight'] : [key];
        change({
            disabled: value.disabled.includes(key)
                ? value.disabled.filter((k) => !keys.includes(k))
                : [...value.disabled, ...keys],
        });
    };
    const save = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const patch: Partial<HealthSettings> = {};
        for (const key of Object.keys({ ...goalDefaults, ...units }) as (keyof typeof goalDefaults | keyof typeof units)[]) {
            if (key === 'sleepGoal' && data.has('hours'))
                patch.sleepGoal = Number(data.get('hours')) * 60 + Number(data.get('minutes'));
            else if (data.has(key)) patch[key] = Number(data.get(key));
        }
        Object.assign(patch, {
            disabled: value.disabled,
            purposes: value.purposes,
            painAreas: value.painAreas,
            hidden: value.hidden,
            calendar: value.calendar,
            reminder: value.reminder,
        });
        if (!updateSettings(settings, patch)) {
            setError('목표 범위와 수면 시간을 확인해 주세요.');
            return;
        }
        try {
            await onSave(patch);
            onClose();
        } catch {
            setError('저장하지 못했어요. 연결을 확인해 주세요.');
        }
    };
    return (
        <form onSubmit={save}>
            <fieldset disabled={busy}>
                <div className="hj-fields">
                    {(['height', 'cupMl'] as const).map((key) => (
                        <label key={key}>
                            {units[key]}
                            <input
                                type="number"
                                min={1}
                                step="any"
                                max={key === 'height' ? 300 : 9999}
                                name={key}
                                defaultValue={settings[key]}
                                required
                            />
                        </label>
                    ))}
                </div>
                {latest?.kind === 'body' && (
                    <p>
                        최근 인바디 · {latest.date}
                        <br />
                        {bodyLine(latest)}
                    </p>
                )}
                <h3>건강 목표</h3>
                <p>체크를 해제하면 해당 목표를 사용하지 않아요. 변경한 목표는 오늘부터 적용해요.</p>
                <div className="hj-fields">
                    {(Object.keys(targets) as (keyof typeof targets)[]).map((key) => {
                        const off = value.disabled.includes(key);
                        return (
                            <div className="hj-field" key={key}>
                                <label className="hj-check">
                                    <input type="checkbox" checked={!off} onChange={() => toggleGoal(key)} />
                                    {targets[key]}
                                </label>
                                {key === 'sleepGoal' ? (
                                    <div className="hj-pair">
                                        <input
                                            type="number"
                                            name="hours"
                                            aria-label="수면 목표 시간"
                                            disabled={off}
                                            min={0}
                                            max={24}
                                            defaultValue={Math.floor(value.sleepGoal / 60)}
                                            required
                                        />
                                        <input
                                            type="number"
                                            name="minutes"
                                            aria-label="수면 목표 분"
                                            disabled={off}
                                            min={0}
                                            max={59}
                                            defaultValue={value.sleepGoal % 60}
                                            required
                                        />
                                    </div>
                                ) : (
                                    <input
                                        type="number"
                                        name={key}
                                        aria-label={targets[key]}
                                        min={['gymGoal', 'volleyballGoal'].includes(key) ? 1 : 0.1}
                                        max={key === 'fatGoal' ? 100 : 50000}
                                        step={['gymGoal', 'volleyballGoal'].includes(key) ? 1 : 'any'}
                                        disabled={off}
                                        defaultValue={value[key]}
                                        required
                                    />
                                )}
                            </div>
                        );
                    })}
                </div>
                <details>
                    <summary>브레빌 아메리카노</summary>
                    <div className="hj-fields">
                        {(['coffeeMl', 'shots', 'mgPerShot'] as const).map((key) => (
                            <label key={key}>
                                {units[key]}
                                <input
                                    type="number"
                                    name={key}
                                    min={key === 'coffeeMl' ? 1 : 0}
                                    max={key === 'shots' ? 20 : 9999}
                                    step="any"
                                    required
                                    defaultValue={value[key]}
                                />
                            </label>
                        ))}
                    </div>
                    <p>카페인 함량은 원두와 추출 방식에 따라 달라져요.</p>
                </details>
                <details>
                    <summary>운동 목적과 관리 부위</summary>
                    <div className="hj-picks">
                        {Array.from(new Set([...purposes, ...value.purposes])).map((item) => (
                            <button
                                key={item}
                                type="button"
                                aria-pressed={value.purposes.includes(item)}
                                onClick={() => change({ purposes: toggle(value.purposes, item) })}
                            >
                                {item}
                            </button>
                        ))}
                    </div>
                    <div className="hj-row">
                        <input
                            placeholder="운동 목적 직접 입력"
                            aria-label="운동 목적 직접 입력"
                            value={custom}
                            maxLength={60}
                            onChange={(e) => setCustom(e.target.value)}
                        />
                        <button
                            type="button"
                            className="work-button"
                            disabled={!custom.trim() || value.purposes.includes(custom.trim())}
                            onClick={() => {
                                change({ purposes: [...value.purposes, custom.trim()] });
                                setCustom('');
                            }}
                        >
                            추가
                        </button>
                    </div>
                    <h3>오늘 화면에서 볼 통증 부위</h3>
                    <div className="hj-picks">
                        {painAreas.map((area) => (
                            <button
                                key={area}
                                type="button"
                                aria-pressed={value.painAreas.includes(area)}
                                onClick={() => change({ painAreas: toggle(value.painAreas, area) })}
                            >
                                {area}
                            </button>
                        ))}
                    </div>
                </details>
                <details>
                    <summary>카드 표시 · 알림 · 개인 캘린더</summary>
                    <div className="hj-picks">
                        {Object.entries(cardNames).map(([key, title]) => (
                            <button
                                key={key}
                                type="button"
                                aria-pressed={!value.hidden.includes(key)}
                                onClick={() => change({ hidden: toggle(value.hidden, key) })}
                            >
                                {title}
                            </button>
                        ))}
                    </div>
                    <label>
                        물 마시기 알림
                        <select value={value.reminder} onChange={(e) => change({ reminder: Number(e.target.value) })}>
                            <option value={0}>사용 안 함</option>
                            {[60, 90, 120, 180].map((n) => (
                                <option value={n} key={n}>
                                    {n}분마다
                                </option>
                            ))}
                        </select>
                    </label>
                    <p>오늘의 건강 화면을 열어 두었을 때만 앱 안에서 알려드려요.</p>
                    <label className="hj-check">
                        <input
                            type="checkbox"
                            checked={value.calendar}
                            onChange={(e) => change({ calendar: e.target.checked })}
                        />
                        개인 캘린더 연동
                    </label>
                    <p>일정관리에서 직접 건강 태그를 붙인 일정만 보여요. 예정된 운동이나 회식은 실적으로 계산하지 않아요.</p>
                </details>
            </fieldset>
            {error && <p role="alert">{error}</p>}
            <footer>
                <button type="button" className="work-button" disabled={busy} onClick={onClose}>
                    취소
                </button>
                <button type="submit" className="work-primary" disabled={busy}>
                    저장하기
                </button>
            </footer>
        </form>
    );
}
