import React, { useState } from 'react';
import { exerciseBreakdown, valueText, type Report } from '../utils/healthReports';
import HealthSummaryMetrics from './HealthSummaryMetrics';
import HealthSymbol from './HealthSymbol';

type Breakdown = ReturnType<typeof exerciseBreakdown>;
type Props = {
    recent: Report;
    hasRecords: boolean;
    start: (name: string, minutes?: number) => void;
};
const shortDate = (date: string) => date.slice(5).replace('-', '.');
const weekday = (date: string) => '일월화수목금토'[new Date(date).getUTCDay()];
const timeMetric = (minutes: number) => minutes > 0 && minutes < 1
    ? { value: minutes * 60, unit: '초' } : { value: minutes || undefined, unit: '분' };

function DailyChart({ days }: Pick<Breakdown, 'days'>) {
    const key = days.some(day => day.minutes != null) ? 'minutes' : 'sets';
    const max = Math.max(...days.map(day => day[key] ?? 0));
    const unit = key === 'minutes' ? '분' : '세트';
    const title = !max ? '날짜별 활동' : key === 'minutes' ? '날짜별 운동 시간' : '날짜별 근력 세트';
    return <section className="ej-time" data-empty={!max}>
        <div className="ej-chart-head">
            <h3>{title}{key === 'minutes' && <small> (분)</small>}</h3>
            <span>{shortDate(days[0].date)} – {shortDate(days[days.length - 1].date)}</span>
        </div>
        <ol aria-label={title}>
            {days.map(day => {
                const { date, status } = day;
                const value = day[key];
                const label = value ? valueText(value, unit) : status;
                return <li key={date} title={date + ' · ' + label} aria-label={date + ' ' + label}>
                    <div>
                        <span style={{ height: (value ? value * 100 / max : 0) + '%' }}>
                            <b>{value ? valueText(value) : status === '미기록' ? '—' : status}</b>
                        </span>
                    </div>
                    <time dateTime={date}><span>{Number(date.slice(-2))}일</span>{weekday(date)}</time>
                </li>;
            })}
        </ol>
    </section>;
}

function ActivityChart({ times, sets }: Pick<Breakdown, 'times' | 'sets'>) {
    const [choice, setChoice] = useState<'sets' | 'times'>('sets');
    const byRegion = sets.length > 0 && (choice === 'sets' || !times.length);
    const rows = byRegion ? sets : times;
    if (!rows.length) return null;
    return <section className="ej-distribution">
        <div className="ej-chart-head">
            <h3>{byRegion ? '부위별 근력 세트' : '종목별 운동 시간'}</h3>
            {!!times.length && !!sets.length && <div role="group" aria-label="운동량 분류">
                <button type="button" aria-pressed={byRegion} onClick={() => setChoice('sets')}>부위별</button>
                <button type="button" aria-pressed={!byRegion} onClick={() => setChoice('times')}>종목별</button>
            </div>}
        </div>
        <ul data-long={rows.some(([name]) => name.length > 9)}>
            {rows.map(([name, count]) => <li key={name}>
                <span>{name}</span>
                <div aria-hidden="true"><div style={{ width: (100 * count / rows[0][1]) + '%' }}/></div>
                <strong>{valueText(count, byRegion ? '세트' : '분')}</strong>
            </li>)}
        </ul>
    </section>;
}

export default function HealthExerciseSummary({ recent, hasRecords, start }: Props) {
    const { days, sets, times } = exerciseBreakdown(recent);
    const emptyMessage = !hasRecords ? '아직 운동 기록이 없어요. 운동이나 휴식을 기록하면 최근 7일의 활동을 볼 수 있어요.'
        : days.some(day => day.status === '예정') ? '예정된 운동은 세트를 완료하면 운동량에 반영돼요.'
        : '최근 7일간 운동과 휴식 기록이 없어요.';
    return <section className="hj-panel hj-summary-panel ej-overview">
        <div className="ej-header">
            <h2>운동 일지 <span>최근 7일</span></h2>
            <button type="button" className="work-primary" onClick={() => start('헬스')}>
                <svg className="hj-icon" aria-hidden="true" viewBox="0 0 24 24">
                    <path d="M5 12h14M12 5v14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                </svg>운동 기록
            </button>
            <div className="ej-quick">
                <button type="button" className="work-button" onClick={() => start('배구')}><HealthSymbol name="volleyball"/>배구</button>
                <button type="button" className="work-button" onClick={() => start('농구 지도', 40)}><HealthSymbol name="basketball"/>농구 지도 40분</button>
                <button type="button" className="work-button" onClick={() => start('휴식')}><HealthSymbol name="rest"/>휴식</button>
            </div>
        </div>
        {recent.exerciseDays ? <>
            <HealthSummaryMetrics metrics={[
                { key: 'activeDays', label: '운동한 날', value: recent.activeDays, unit: '일' },
                { key: 'stopwatch', label: '총 운동 시간', ...timeMetric(recent.minutes.total) },
                { key: 'exercise', label: '근력 세트', value: recent.sets || undefined, unit: '세트' },
                { key: 'cardio', label: '유산소 시간', ...timeMetric(recent.cardio) },
            ]}/>
            <div className="ej-charts">
                <DailyChart days={days}/>
                <ActivityChart times={times} sets={sets}/>
            </div>
        </> : <p className="ej-no-data">{emptyMessage}</p>}
    </section>;
}
