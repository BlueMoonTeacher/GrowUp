import React, { useState } from 'react';
import { seoulDate, type HealthSettings } from '../utils/healthLog';
import { duration, valueText, weeklyMeasures, type Report } from '../utils/healthReports';
import HealthSummaryMetrics from './HealthSummaryMetrics';
import './HealthWeekSummary.css';

type Week = ReturnType<typeof weeklyMeasures>;
type State = Week[number]['water']['state'];
type Props = {
    now: Report;
    previous?: Report;
    settings: HealthSettings;
    onCompare: (enabled: boolean) => void;
};

const weekdays = '월화수목금토일';
const dailyGoals = [
    { key: 'water', label: '순수 물', unit: 'mL' },
    { key: 'protein', label: '단백질', unit: 'g' },
    { key: 'sleep', label: '수면', unit: '분' },
] as const;
const labels = { met: '달성', below: '목표 미만', missing: '미기록', off: '목표 꺼짐', future: '예정' };
const format = (n: number, unit: string) => unit === '분' ? duration(n) : valueText(n, unit);
const range = ({ start, end }: Report) => {
    const from = start.slice(0, 4) === end.slice(0, 4) ? 5 : 2;
    return [start, end].map(date => date.slice(from).replaceAll('-', '.')).join(' – ');
};

function GoalMark({ state }: { state: State }) {
    return <span className="hw-mark" data-state={state} aria-hidden="true">
        {state === 'met' && <svg viewBox="0 0 16 16" fill="none">
            <path d="m3 8 3.2 3.2L13 4.8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>}
    </span>;
}

function GoalCalendar({ week }: { week: Week }) {
    const rows = dailyGoals.filter(({ key }) => week.some(day => day[key].goal != null));
    if (!rows.length) return null;
    const states = new Set(rows.flatMap(({ key }) => week.map(day => day[key].state)));
    return <section className="hw-goals">
        <h3>요일별 목표 달성</h3>
        <table aria-label="요일별 목표 달성과 달성 일수">
            <thead><tr>
                <th scope="col">항목</th>
                {week.map(({ date }, i) => <th scope="col" key={date} title={date}>{weekdays[i]}</th>)}
                <th scope="col">달성</th>
            </tr></thead>
            <tbody>{rows.map(({ key, label, unit }) => {
                const recorded = week.filter(day => ['met', 'below'].includes(day[key].state));
                const hits = recorded.filter(day => day[key].state === 'met').length;
                return <tr key={key}>
                    <th scope="row">{label}</th>
                    {week.map(day => {
                        const { state, value, goal } = day[key];
                        const text = [day.date, label, labels[state], value != null && format(value, unit),
                            goal != null && '목표 ' + format(goal, unit)].filter(Boolean).join(' · ');
                        return <td key={day.date} aria-label={text} title={text}><GoalMark state={state}/></td>;
                    })}
                    <td>{recorded.length ? hits + '일' : <span aria-label="집계 없음">—</span>}</td>
                </tr>;
            })}</tbody>
        </table>
        <div className="hw-legend">
            {(['met', 'below', 'missing', 'off'] as const).map(state => states.has(state) &&
                <span key={state}><GoalMark state={state}/>{labels[state]}</span>)}
        </div>
    </section>;
}

function IntakeChart({ week }: { week: Week }) {
    const [key, setKey] = useState<'water' | 'protein'>(() =>
        week.some(d => d.water.value != null) ? 'water' : 'protein');
    const unit = key === 'water' ? 'mL' : 'g';
    const peak = Math.max(...week.map(day => day[key].value ?? 0));
    const hasRecords = week.some(day => day[key].value != null);
    const longLabels = week.some(day => day[key].value != null && valueText(day[key].value).length > 5);
    return <section className="hw-intake" data-kind={key}>
        <div className="hj-row">
            <h3>요일별 섭취량 <small>({unit})</small></h3>
            <div className="hw-pick" role="group" aria-label="섭취량 항목">
                {(['water', 'protein'] as const).map(item =>
                    <button key={item} type="button" aria-pressed={key === item} onClick={() => setKey(item)}>
                        {item === 'water' ? '순수 물' : '단백질'}
                    </button>)}
            </div>
        </div>
        {hasRecords ? <ul className="hw-bars" data-long={longLabels} aria-label={key === 'water' ? '순수 물 섭취량' : '단백질 섭취량'}>
            {week.map((day, i) => {
                const { value, state } = day[key];
                const label = value == null ? (state === 'future' ? '예정' : '미기록') : format(value, unit);
                return <li key={day.date} title={day.date + ' · ' + label} aria-label={weekdays[i] + '요일 ' + label}>
                    <div><span style={{ '--fill': (peak && value ? value / peak * 100 : 0) + '%' } as React.CSSProperties}>
                        <b>{value == null ? (state === 'future' ? '' : '—') : valueText(value)}</b>
                    </span></div>
                    {weekdays[i]}
                </li>;
            })}
        </ul> : <p className="hr-blank">이 주에는 {key === 'water' ? '순수 물' : '단백질'} 기록이 없어요.</p>}
    </section>;
}

function comparison(current: number | undefined, previous: number | undefined, unit: string) {
    if (previous == null) return;
    if (current == null) return '지난주 ' + format(previous, unit);
    const delta = unit === '분' ? Math.round(current - previous) : Number((current - previous).toFixed(2));
    if (delta === 0) return '지난주와 같음';
    return <>지난주 대비 <b>{delta > 0 ? '+' : '−'}{format(Math.abs(delta), unit)}</b></>;
}

export default function HealthWeekSummary({ now, previous, settings, onCompare }: Props) {
    const week = weeklyMeasures(now, settings, seoulDate());
    const empty = !now.days.length;
    const active = now.exerciseDays ? now.activeDays : undefined;
    const showIntake = !!(now.water.count || now.protein.count);
    return <section className="hj-panel hj-summary-panel hw-overview">
        <div className="hj-row hw-header">
            <h2>주간 리포트 <span>{range(now)}</span></h2>
            <label>
                <input type="checkbox" checked={!!previous} onChange={e => onCompare(e.target.checked)}/>
                지난주와 비교
            </label>
        </div>
        {empty ? <p className="hr-blank">선택한 주에는 건강 기록이 없어요.{!!previous?.days.length && ' 아래에서 지난주 기록을 확인할 수 있어요.'}</p> :
            <HealthSummaryMetrics metrics={[
                ...dailyGoals.map(({ key, label, unit }) => {
                    const stats = now[key];
                    const prior = previous?.[key];
                    const compare = key !== 'sleep' || (stats.count >= 2 && prior && prior.count >= 2);
                    return {
                        key, label: '평균 ' + label, value: stats.mean, unit,
                        note: (compare && comparison(stats.mean, prior?.mean, unit))
                            || (stats.count ? stats.count + '일 기록' : undefined),
                    };
                }),
                { key: 'exercise', label: '운동한 날', value: active, unit: '일',
                    note: comparison(active, previous?.exerciseDays ? previous.activeDays : undefined, '일')
                        || (now.minutes.count ? '총 ' + duration(now.minutes.total) : undefined) },
            ]}/>}
        {(showIntake || now.sleep.count > 0) && <div className="hw-visuals">
            <GoalCalendar week={week}/>
            {showIntake && <IntakeChart week={week}/>}
        </div>}
        {(!empty || !!previous?.days.length) && <p className="hw-caption">
            <span>평균은 기록한 날만 계산해요.</span>
            {previous && <span>지난주 {range(previous)}</span>}
        </p>}
    </section>;
}
