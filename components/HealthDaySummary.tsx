import React from 'react';
import { durationParts, valueText, waterByTime, type Report, type healthDay } from '../utils/healthReports';
import HealthSymbol from './HealthSymbol';
import './HealthDaySummary.css';

type Props = {
    day: ReturnType<typeof healthDay>;
    recent: Report;
    today: boolean;
    onWeekly: () => void;
};

function SummaryValue({value, unit}: {value?: number; unit: string}) {
    if (value == null) return <span className="hj-unlogged">미기록</span>;
    const parts = unit === '분' ? durationParts(value) : [{value, unit}];
    return <>{parts.map(part => (
        <span key={part.unit}>{valueText(part.value)}<small>{part.unit}</small></span>
    ))}</>;
}

function RecentAverages({recent}: {recent: Report}) {
    const rows = [
        {label: '순수 물', stat: recent.water, hits: recent.waterHits, unit: 'mL'},
        {label: '단백질', stat: recent.protein, hits: recent.proteinHits, unit: 'g'},
    ];
    const showHits = rows.some(row => row.hits != null);
    const shortDate = (date: string) => date.slice(5).replace('-', '.');
    return <details open>
        <summary>최근 7일 평균{showHits && '과 목표 달성'}
            <span>{shortDate(recent.start)} – {shortDate(recent.end)}</span>
        </summary>
        <table aria-label="최근 7일 기록일 기준 평균과 목표 달성일">
            <thead><tr>
                <th scope="col">항목</th>
                <th scope="col">일평균</th>
                <th scope="col">기록일</th>
                {showHits && <th scope="col">목표 달성</th>}
            </tr></thead>
            <tbody>
                {rows.map(({label, stat, hits, unit}) => <tr key={label}>
                    <th scope="row">{label}</th>
                    <td><SummaryValue value={stat.mean} unit={unit}/></td>
                    <td>{stat.count}일</td>
                    {showHits && <td>{hits == null ? <span aria-label="집계 없음">—</span> : hits + '일'}</td>}
                </tr>)}
            </tbody>
        </table>
    </details>;
}

function WaterHours({day}: Pick<Props, 'day'>) {
    return <details open>
        <summary>시간대별 물 섭취량<span>하루 총량 대비</span></summary>
        <ul className="hj-water-hours">
            {waterByTime(day.entries).map(({from, ml}) => {
                const share = day.water && ml != null ? ml / day.water * 100 : 0;
                return <li key={from}>
                    <span>{from}시~{from + 6}시</span>
                    <span className="hj-hour-track" aria-hidden="true">
                        <span style={{width: share + '%'}}/>
                    </span>
                    <strong><SummaryValue value={ml} unit="mL"/></strong>
                    <span className="hj-hour-share">{ml != null && Math.round(share) + '%'}</span>
                </li>;
            })}
        </ul>
    </details>;
}

export default function HealthDaySummary({day, recent, today, onWeekly}: Props) {
    const metrics = [
        {key: 'water', label: '순수 물', unit: 'mL'},
        {key: 'beverages', label: '전체 음료', unit: 'mL'},
        {key: 'protein', label: '단백질', unit: 'g'},
        {key: 'sleep', label: '수면', unit: '분'},
    ] as const;
    const title = today ? '오늘의 건강 요약' : '건강 요약';
    return <section className="hj-panel hj-day-summary" aria-label={title}>
        <div className="hj-row">
            <h2>{title}</h2>
            <button className="hj-text" onClick={onWeekly}>주간 리포트
                <svg aria-hidden="true" className="hj-icon" viewBox="0 0 24 24">
                    <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
            </button>
        </div>
        {day.entries.length ? <dl>
            {metrics.map(({key, label, unit}) => <div key={key}>
                <dt><HealthSymbol name={key}/>{label}</dt>
                <dd><SummaryValue value={day[key]} unit={unit}/></dd>
            </div>)}
        </dl> : <p>기록한 항목을 모아 보여드려요.</p>}
        <div className="hj-day-detail">
            <RecentAverages recent={recent}/>
            {day.water != null && <WaterHours day={day}/>}
        </div>
    </section>;
}
