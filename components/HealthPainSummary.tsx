import React, { useState } from 'react';
import type { HealthInput } from '../utils/healthLog';
import { valueText, type painBreakdown } from '../utils/healthReports';
import HealthSummaryMetrics from './HealthSummaryMetrics';
import './HealthPainSummary.css';

type Summary = ReturnType<typeof painBreakdown>;
const short = (date: string) => date.slice(5).replace('-', '.');

export function PainMetrics({ summary }: { summary: Summary }) {
    const { series, peakDays, peak, average, count } = summary;
    const latest = series.at(-1);
    if (!latest) return null;
    return <HealthSummaryMetrics metrics={[
        { key: 'pain', label: '최근 일평균', value: latest.mean, unit: '점',
            note: short(latest.date) + ' · ' + latest.count + '회 기록' },
        { key: 'average', label: '기간 평균', value: average, unit: '점', note: '일평균 기준' },
        { key: 'peak', label: '최고 점수', value: peak, unit: '점',
            note: short(peakDays.at(-1)!) + (peakDays.length > 1 ? ' 외 ' + (peakDays.length - 1) + '일' : '') },
        { key: 'activeDays', label: '기록한 날', value: series.length, unit: '일', note: '총 ' + count + '회 기록' },
    ]}/>;
}

export function PainAreas({ areas, area, select }: {
    areas: Summary['areas']; area: string; select: (name: string) => void;
}) {
    return <section className="hp-areas">
        <div className="hp-line"><h3>부위별 평균</h3><span>10점 만점</span></div>
        <div role="group" aria-label="부위별 평균 통증">
            {areas.map(({ name, days, average }) => <button type="button" key={name}
                aria-pressed={name === area} onClick={() => select(name)}>
                <span>{name}</span>
                <span className="hp-track" aria-hidden="true">
                    {average != null && <span style={{ width: average * 10 + '%' }}/>}
                </span>
                <b>{valueText(average, '점')}</b>
                <span>{days ? days + '일' : '—'}</span>
            </button>)}
        </div>
    </section>;
}

type Observation = Summary['observations'][number];

function PainDetail({ entry }: { entry: Observation }) {
    if (entry.kind === 'exercise') {
        return <>
            <span>{entry.otherName || entry.name} · 운동 일지</span>
            <strong>
                {entry.beforePain != null && <span>운동 전 {entry.beforePain}점</span>}
                {entry.afterPain != null && <span>직후 {entry.afterPain}점</span>}
            </strong>
        </>;
    }
    const context = [entry.timing, ...(entry.situations ?? []), ...(entry.symptoms ?? [])].filter(Boolean);
    const notes = [entry.hospital && '병원 방문', entry.treatment && '치료 ' + entry.treatment,
        entry.medication && '복용 약물 ' + entry.medication, entry.note].filter(Boolean);
    return <>
        <span>{context.join(' · ') || '통증 기록'}</span>
        <strong>{entry.score}점</strong>
        {!!notes.length && <details>
            <summary>{entry.treatment || entry.hospital || entry.medication ? '치료 기록' + (entry.note ? ' 및 메모' : '') : '메모'}</summary>
            <p>{notes.join(' · ')}</p>
        </details>}
    </>;
}

export function PainHistory({ observations, area, open }: {
    observations: Observation[]; area: string; open: (entry: HealthInput, id: string, date: string) => void;
}) {
    const [limit, setLimit] = useState(5);
    return <section className="hj-panel hp-history">
        <h2>{area} 상세 기록 <small>{observations.length}건</small></h2>
        <ol>{observations.slice(0, limit).map(entry => <li key={entry.date + entry.id}>
            <time dateTime={entry.date + 'T' + entry.time}>{short(entry.date)} <span>{entry.time}</span></time>
            <PainDetail entry={entry}/>
            <button type="button" className="hj-text" onClick={() => open(entry, entry.id, entry.date)}
                aria-label={entry.date + ' ' + entry.time + (entry.kind === 'exercise' ? ' 운동 일지 수정' : ' 통증 기록 수정')}>수정</button>
        </li>)}</ol>
        {observations.length > limit && <button type="button" className="hj-text hp-more" onClick={() => setLimit(n => n + 10)}>
            이전 기록 더 보기
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                <path d="m3 6 5 5 5-5"/>
            </svg>
        </button>}
    </section>;
}
