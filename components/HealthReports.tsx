import React, { useMemo, useRef, useState } from 'react';
import { goalsAt, seoulTime, shiftDay, weekStart, type HealthEntry, type HealthInput, type HealthSettings } from '../utils/healthLog';
import { dailySummary, defaultDaily, painAreas } from '../utils/healthDaily';
import { isScheduleDate } from '../utils/scheduleRange';
import {
    bodyLine, bodyMetrics, dailySeries, duration, followingDays, healthCopy, measure, metrics, periodLength, sections,
    sectionKeys, sortByStamp, summarizePeriod, valueText, type BodyRecord, type Metric, type Report, type Section,
} from '../utils/healthReports';
import './HealthReports.css';

type Props = {
    date: string;
    history: HealthEntry[];
    settings: HealthSettings;
    open: (entry: HealthInput, id?: string, date?: string) => void;
};

const short = (date: string) => date.slice(5).replace('-', '.');
const mark = (value: number, unit: string) => valueText(value, unit);
const signed = (value: number, unit: string) => (value > 0 ? '+' : '') + mark(value, unit);
const rangeLabel = (start: string, end: string) => start.slice(0, 4) === end.slice(0, 4)
    ? short(start) + ' ~ ' + short(end) : start + ' ~ ' + end;

type Dot = { date: string; time?: string; value?: number };
type ChartProps = {
    title: string; start: string; end: string; series: Dot[]; unit: string;
    limits?: [number, number]; goal?: number[]; daily?: boolean;
};

function TrendChart({ title, start, end, series, unit, limits, goal = [], daily }: ChartProps) {
    const [cursor, setCursor] = useState<number>();
    const points = series.filter(d => d.value != null);
    if (!points.length) return <p className="hr-blank">이 기간에 기록한 {title} 수치가 없어요.</p>;
    const values = [...points.map(p => p.value), ...goal];
    const pad = Math.max((Math.max(...values) - Math.min(...values)) * .15, 1);
    const step = unit === '분' ? 30 : 1;
    const [min, max] = limits ?? [Math.max(0, Math.floor((Math.min(...values) - pad) / step) * step),
        Math.ceil((Math.max(...values) + pad) / step) * step];
    const format = (n: number) => unit === '분' ? duration(n) : mark(n, unit);
    const span = periodLength(start, end) - (daily ? 1 : 0);
    const crossYear = start.slice(0,4) !== end.slice(0,4);
    const coords = points.map(point => {
        const [h, m] = (point.time ?? '12:00').split(':').map(Number);
        const days = periodLength(start, point.date) - 1 + (daily ? 0 : (h * 60 + m) / 1440);
        return { ...point, x: span ? days * 100 / span : 50, y: 100 * (max - point.value) / (max - min) };
    });
    const y = (value: number) => (max - value) * 100 / (max - min);
    const current = coords[cursor] ?? coords[coords.length - 1];
    const week = daily && span === 6;
    const labels = Array.from({ length: week ? 7 : Math.min(3, periodLength(start, end)) },
        (_, i) => shiftDay(start, Math.round(i * (week ? 1 : (periodLength(start, end) - 1) / 2))));
    const line = coords.map((p, i) => {
        const gap = daily && i > 0 && periodLength(coords[i - 1].date, p.date) > 2;
        return (!i || gap ? 'M' : 'L') + p.x + ' ' + p.y;
    }).join(' ');
    function inspect(e: React.PointerEvent<HTMLDivElement>) {
        const box = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - box.left) * 100 / box.width;
        setCursor(coords.reduce((nearest, dot, i) =>
            Math.abs(x - dot.x) < Math.abs(x - coords[nearest].x) ? i : nearest, 0));
    }
    return <figure className="hr-chart">
        <figcaption>
            <span>{current.date} {current.time}</span><strong>{format(current.value)}</strong>
            {goal.length > 0 && <span>목표 {goal.map(format).join(' ~ ')}</span>}
        </figcaption>
        <div className="hr-scale">
            <span>{format(max)}</span><span>{format(min)}</span>
            <div className="hr-plot" role="slider" tabIndex={0} aria-label={title + ' 변화'}
                aria-valuemin={1} aria-valuemax={coords.length} aria-valuenow={coords.indexOf(current) + 1}
                aria-valuetext={current.date + ' ' + format(current.value)}
                onPointerDown={inspect} onPointerMove={inspect} onKeyDown={e => {
                    const i = coords.indexOf(current);
                    const index = { ArrowLeft: i - 1, ArrowDown: i - 1, ArrowRight: i + 1, ArrowUp: i + 1, Home: 0, End: coords.length - 1 }[e.key];
                    if (index != null) {
                        e.preventDefault();
                        setCursor(Math.min(coords.length - 1, Math.max(0, index)));
                    }
                }}>
                <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
                    <path d="M0 0H100 M0 50H100 M0 100H100" stroke="var(--rule)" vectorEffect="non-scaling-stroke"/>
                    {goal.length > 1 && <rect y={y(goal[1])} width="100" height={y(goal[0]) - y(goal[1])} fill="#e1f5eb"/>}
                    {goal.map((g, i) => <line key={i} x1="0" x2="100" y1={y(g)} y2={y(g)}
                        stroke="#687e73" strokeDasharray="5 4" vectorEffect="non-scaling-stroke"/>)}
                    <path d={line} fill="none" stroke="currentColor" strokeWidth="2.4" vectorEffect="non-scaling-stroke"/>
                </svg>
                {coords.map((dot, i) => <i key={i} data-current={current === dot} style={{ top: dot.y + '%', left: dot.x + '%' }}/>)}
            </div>
            <div className="hr-axis">{labels.map((label, i) =>
                <span key={i}>{week ? '일월화수목금토'[new Date(label).getUTCDay()] :
                    crossYear ? label.slice(2).replaceAll('-', '.') : short(label)}</span>)}</div>
        </div>
    </figure>;
}

type Row = [string, (r: Report) => React.ReactNode];
const mean = (stats: Report['water'], unit: string) => stats.count ? <>
    {unit === '분' ? duration(stats.mean) : mark(stats.mean, unit)}
    <small>7일 중 {stats.count}일 기록</small>
</> : '미기록';
const sessions = (r: Report, n: number, unit = '회') => r.exerciseDays ? mark(n, unit) : '미기록';
const drinking = (r: Report, n: number) => r.sober || r.drank ? mark(n, '일') : '미기록';
const recent = (r: Report, key: Metric) => {
    const last = r.latest(key);
    return last ? <>{mark(last[key], bodyMetrics[key][1])}<small>{last.date}</small></> : '미기록';
};

function Compare({ title, now, previous, rows, children }: {
    title: string; now: Report; previous?: Report; rows: Row[]; children?: React.ReactNode;
}) {
    return <section className="hj-panel hr-table">
        <h2>{title}</h2>
        <table>
            <thead><tr><th scope="col">항목</th><th scope="col">선택한 주</th>{previous && <th scope="col">지난주</th>}</tr></thead>
            <tbody>{rows.map(([label, get]) => <tr key={label}>
                <th scope="row">{label}</th><td>{get(now)}</td>{previous && <td>{get(previous)}</td>}
            </tr>)}</tbody>
        </table>
        {children}
    </section>;
}

function PainComparison({ rows, area }: { rows: ReturnType<typeof followingDays>; area: string }) {
    const workouts = rows.filter(r => r.day.activities.length && (r.before.length || r.after.length || r.morning.length));
    const score = (values: number[]) => values.length ? values.join(', ') + '점' : '미기록';
    return <section className="hj-panel hr-table">
        <h2>운동 전후와 다음 날 아침</h2>
        {workouts.length ? <>
            <p>{area} 통증을 기록한 시점별로 모았어요. 점수 변화만으로 원인을 알 수는 없어요.</p>
            <table>
                <thead><tr><th scope="col">운동</th><th scope="col">운동 전</th><th scope="col">직후</th><th scope="col">다음 아침</th></tr></thead>
                <tbody>{workouts.map(({ day, before, after, morning }) => <tr key={day.date}>
                    <th scope="row">{short(day.date)}
                        {day.activities.map((a, i) => <small key={i}>{a.name} {a.minutes ? duration(a.minutes) : ''}</small>)}
                    </th>
                    <td>{score(before)}</td><td>{score(after)}</td><td>{score(morning)}</td>
                </tr>)}</tbody>
            </table>
        </> : <p>운동한 날과 다음 날 아침에 {area} 통증을 기록하면 점수를 함께 볼 수 있어요.</p>}
    </section>;
}

function WeeklyContext({ report, rows }: { report: Report; rows: ReturnType<typeof followingDays> }) {
    const symptoms = report.days.filter(d => d.symptoms.length);
    return <section className="hj-panel hr-table">
        <h2>전날 활동과 다음 날 컨디션</h2>
        {rows.length ? <table>
            <thead><tr><th scope="col">전날 기록</th><th scope="col">다음 날 수면</th><th scope="col">컨디션</th></tr></thead>
            <tbody>{rows.map(({ day, next }) => <tr key={day.date}>
                <th scope="row">{short(day.date)}<small>{[day.drank && '음주', day.lastCaffeine && '마지막 카페인 ' + day.lastCaffeine,
                    ...day.activities.map(a => a.name)].filter(Boolean).join(' · ')}</small></th>
                <td>{duration(next?.sleep)}</td>
                <td>{mark(next?.condition, '/5')}<small>{next?.symptoms.join(' · ')}</small></td>
            </tr>)}</tbody>
        </table> : <p>카페인, 음주, 운동을 기록하면 다음 날 수면과 컨디션이 함께 표시돼요.</p>}
        {symptoms.length > 0 && <details>
            <summary>요일별 근육통과 피로 등 증상 보기</summary>
            {symptoms.map(d => <p key={d.date}>{short(d.date)}　{d.symptoms.join(' · ')}</p>)}
        </details>}
    </section>;
}

export function WeeklyReport({ date, history, settings }: Props) {
    const [compare, setCompare] = useState(true);
    const start = weekStart(date);
    const end = shiftDay(start, 6);
    const now = summarizePeriod(history, settings, start, end);
    const last = summarizePeriod(history, settings, shiftDay(start, -7), shiftDay(start, -1));
    const paired = followingDays(history, start, end, '왼쪽 무릎');
    const month = dailySeries(history, date.slice(0, 8) + '01', date.slice(0, 8) + '31');
    const monthCount = month.filter(d => d.drank).length;
    const hasAlcohol = month.some(d => d.drank || d.sober) || !!(now.drank || now.sober || (compare && (last.drank || last.sober)));
    const goals = goalsAt(settings, date);
    const props = { now, previous: compare ? last : undefined };
    const goalResult = (r: Report, field: 'waterHits' | 'proteinHits') => {
        const key = field === 'waterHits' ? 'waterGoal' : 'proteinGoal';
        if (r[field] == null && Array.from({ length: 7 }, (_, i) => goalsAt(settings, shiftDay(r.start, i)))
            .every(s => s.disabled.includes(key))) return '목표 꺼짐';
        return mark(r[field], '일');
    };
    const insights: string[] = [];
    if (now.waterHits) insights.push('물 목표를 ' + now.waterHits + '일 달성했어요.');
    if (now.proteinHits) insights.push('단백질 목표를 ' + now.proteinHits + '일 달성했어요.');
    if (compare && now.sleep.count >= 2 && last.sleep.count >= 2) {
        const diff = Math.round(now.sleep.mean - last.sleep.mean);
        if (diff) insights.push('지난주보다 평균 수면 시간이 ' + duration(Math.abs(diff)) + (diff > 0 ? ' 늘었어요.' : ' 줄었어요.'));
    }
    const lunches = now.days.filter(d => {
        const lunch = d.entries.filter(e => e.kind === 'meal').filter(e => e.meal === '점심' && e.status !== '미기록');
        return lunch.length && lunch.every(e => e.status === '결식');
    });
    if (lunches.length) insights.push('점심을 ' + lunches.length + '번 거른 기록이 있어요.');
    const empty = !now.days.length && (!compare || !last.days.length);
    return <div className="hr-report">
        <section className="hj-panel hr-lead">
            <div className="hj-row">
                <h2>{rangeLabel(start, end)} 주간 리포트</h2>
                <label><input type="checkbox" checked={compare} onChange={e => setCompare(e.target.checked)}/> 지난주와 비교</label>
            </div>
            {insights.length > 0 && <strong>{insights.join(' ')}</strong>}
            <p>월요일부터 일요일까지 기록한 날만 평균에 반영해요.{compare && ' 지난주 ' + rangeLabel(last.start, last.end)}</p>
            {empty && <p className="hr-blank">이 기간에는 건강 기록이 없어요. 날짜를 바꾸거나 오늘 탭에서 첫 기록을 남겨 보세요.</p>}
        </section>
        {!empty && <div className="hr-columns">
            <Compare {...props} title="영양과 생활 습관" rows={[
                ['평균 순수 물', r => mean(r.water, 'mL')], ['물 목표 달성', r => goalResult(r, 'waterHits')],
                ['평균 전체 음료', r => mean(r.beverages, 'mL')], ['평균 추정 카페인', r => mean(r.caffeine, 'mg')],
                ['평균 단백질', r => mean(r.protein, 'g')], ['단백질 목표 달성', r => goalResult(r, 'proteinHits')],
                ['결식', r => r.mealDays ? mark(r.skipped, '회') : '미기록'],
                ['평균 야간 수면', r => mean(r.sleep, '분')], ['평균 컨디션', r => mean(r.condition, '/5')],
            ]}/>
            <Compare {...props} title="운동과 휴식" rows={[
                ['헬스', r => sessions(r, r.gym)], ['배구', r => sessions(r, r.volleyball)], ['농구 지도', r => sessions(r, r.basketball)],
                ['총운동 시간', r => duration(r.minutes.count ? r.minutes.total : undefined)],
                ['유산소 시간', r => r.cardio ? duration(r.cardio) : '미기록'],
                ['완료한 근력 세트', r => r.sets ? mark(r.sets, '세트') : '미기록'],
                ['기록한 휴식', r => sessions(r, r.rest, '일')],
            ]}>
                {(!goals.disabled.includes('gymGoal') || !goals.disabled.includes('volleyballGoal')) && <p>주간 목표　{
                    [!goals.disabled.includes('gymGoal') && '헬스 ' + goals.gymGoal + '회',
                    !goals.disabled.includes('volleyballGoal') && '배구 ' + goals.volleyballGoal + '회'].filter(Boolean).join(' · ')}</p>}
                {!!now.regions.length && <p>완료한 부위별 세트<br/>{now.regions.map(([region, n]) => region + ' ' + n + '세트').join(' · ')}</p>}
                {now.activeDays > 0 && <details>
                    <summary>날짜별 운동 보기</summary>
                    {now.days.filter(d => d.activities.length).map(d =>
                        <p key={d.date}>{short(d.date)}　{d.activities.map(a => a.name + (a.minutes ? ' ' + duration(a.minutes) : '')).join(' · ')}</p>)}
                </details>}
            </Compare>
            <Compare {...props} title="회복" rows={[
                ['평균 왼쪽 무릎 통증', r => mean(r.knee, '점')], ['최대 왼쪽 무릎 통증', r => mark(r.kneeMax, '점')],
                ['평균 왼쪽 발바닥 통증', r => mean(r.leftFoot, '점')], ['평균 오른쪽 발바닥 통증', r => mean(r.rightFoot, '점')],
            ]}/>
            <Compare {...props} title="체성분" rows={[
                ['평균 체중', r => mean(r.weight, 'kg')], ['최근 골격근량', r => recent(r, 'muscle')],
                ['최근 체지방률', r => recent(r, 'fatRate')], ['최근 허리둘레', r => recent(r, 'waist')],
            ]}>
                {compare && now.weight.count > 0 && last.weight.count > 0 &&
                    <p>지난주 대비 평균 체중 {signed(now.weight.mean - last.weight.mean, 'kg')}</p>}
            </Compare>
            {hasAlcohol && <Compare {...props} title="음주 기록" rows={[
                ['음주한 날', r => drinking(r, r.drank)], ['금주한 날', r => drinking(r, r.sober)],
                ['추정 순수 알코올', r => r.alcohol.count ? '약 ' + mark(r.alcohol.total, 'g') : '미기록'],
                ['주종별 섭취량', r => r.drinks.length ? r.drinks.map(([name, ml]) => <div key={name}>{name} {mark(ml, 'mL')}</div>) : '미기록'],
            ]}>
                <p>{Number(date.slice(5, 7))}월 음주 일수 {month.some(d => d.drank || d.sober) ? monthCount + '일' : '미기록'}</p>
            </Compare>}
            <PainComparison rows={paired} area="왼쪽 무릎"/>
            <section className="hj-panel hr-table">
                <h2>야간 수면</h2>
                <TrendChart daily title="야간 수면" start={start} end={end} series={now.days.map(d => ({ date: d.date, value: d.sleep }))}
                    unit="분" goal={goals.disabled.includes('sleepGoal') ? [] : [goals.sleepGoal]}/>
                <h2>컨디션</h2>
                <TrendChart daily title="컨디션" start={start} end={end} series={now.days.map(d => ({ date: d.date, value: d.condition }))}
                    unit="/5" limits={[1, 5]}/>
            </section>
            <WeeklyContext report={now} rows={paired}/>
        </div>}
    </div>;
}

export function PainReport({ date, history, settings, open }: Props) {
    const [area, setArea] = useState(settings.painAreas[0] ?? '왼쪽 무릎');
    const [period, setPeriod] = useState(7);
    const start = shiftDay(date, 1 - period);
    const days = dailySeries(history, start, date);
    const series = days.map(d => ({ date: d.date, value: d.painLevels(area).mean }));
    const avg = measure(series.map(s => s.value));
    const max = measure(days.map(d => d.painLevels(area).max)).max;
    const observations = days.flatMap(d => d.pains.filter(p => p.area === area)).reverse();
    const areas = new Set([...settings.painAreas, ...painAreas, ...days.flatMap(d => d.pains.map(p => p.area))]);
    return <div className="hr-report">
        <section className="hj-panel hr-lead">
            <div className="hj-row">
                <h2>통증 기록</h2>
                <button className="work-primary" onClick={() => open({ ...defaultDaily('pain', seoulTime()), area })}>통증 추가</button>
            </div>
            <div className="hr-filters">
                <select value={area} aria-label="통증 부위" onChange={e => setArea(e.target.value)}>
                    {[...areas].map(name => <option key={name}>{name}</option>)}
                </select>
                <div className="hj-picks">
                    {[7, 30].map(n => <button key={n} aria-pressed={period === n} onClick={() => setPeriod(n)}>최근 {n}일</button>)}
                </div>
            </div>
            {avg.count > 0 && <>
                <strong>{area} 평균 {mark(avg.mean, '점')} · 최고 {mark(max, '점')}</strong>
                <p>{period}일 중 {avg.count}일 기록. 하루에 여러 번 기록한 점수는 그날의 평균으로 표시해요.</p>
            </>}
            <TrendChart key={area + date + period} title={area + ' 통증'} start={start} end={date}
                daily series={series} unit="점" limits={[0, 10]}/>
        </section>
        <div className="hr-columns">
            <PainComparison area={area} rows={followingDays(history, start, date, area)}/>
            <section className="hj-panel hr-entries">
                <h2>{area} 상세 기록</h2>
                {observations.length ? observations.map(e => <button key={e.date + e.id} onClick={() => open(e, e.id, e.date)}>
                    <span><small>{e.date}　{e.time}</small>{dailySummary(e)}</span><b>수정</b>
                </button>) : <p>이 기간에 따로 입력한 통증 기록이 없어요.</p>}
            </section>
        </div>
    </div>;
}

const periods = ['최근 7일', '최근 30일', '최근 3개월', '최근 6개월', '최근 1년', '전체'];
function startForPeriod(date: string, period: string, first = date) {
    if (period === '전체') return first;
    if (period === periods[0]) return shiftDay(date, -6);
    if (period === periods[1]) return shiftDay(date, -29);
    const [y, m, d] = date.split('-').map(Number);
    const month = m - 1 - (period === periods[2] ? 3 : period === periods[3] ? 6 : 12);
    const last = new Date(Date.UTC(y, month + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, month, Math.min(d, last) + 1)).toISOString().slice(0, 10);
}
function environment(record: BodyRecord) {
    return [record.source === 'inbody' ? '인바디' : '체중계', record.device, ...[...record.conditions ?? []].sort()].filter(Boolean).join(' · ');
}
function bodyGoal(metric: Metric, settings: HealthSettings) {
    if (metric === 'weight' && !settings.disabled.includes('minWeight') && !settings.disabled.includes('maxWeight')) {
        return [settings.minWeight, settings.maxWeight];
    }
    if (metric === 'muscle' && !settings.disabled.includes('muscleGoal')) return [settings.muscleGoal];
    if (metric === 'fatRate' && !settings.disabled.includes('fatGoal')) return [settings.fatGoal];
    return [];
}

export function BodyReport({ date, history, settings, open, initialMetric, onImport }: Props & {
    initialMetric?: Metric; onImport: () => void;
}) {
    const body = history.filter(e => e.kind === 'body').filter(e => e.date <= date).sort(sortByStamp);
    const [metric, setMetric] = useState<Metric>(() => initialMetric ?? metrics.find(key => body.some(e => e[key] != null)) ?? 'weight');
    const [period, setPeriod] = useState(() => initialMetric || (body.length && body.at(-1)!.date < shiftDay(date,-29)) ? '전체' : '최근 30일');
    const [env, setEnv] = useState(() => initialMetric && body.some(e => environment(e) === '인바디') ? '인바디' : '');
    const [targets, setTargets] = useState<Partial<Record<Metric, string>>>({});
    const [label, unit] = bodyMetrics[metric];
    const start = startForPeriod(date, period, body[0]?.date);
    const records = body.filter(e => !env || environment(e) === env);
    const visible = records.filter(e => e.date >= start);
    const measures = records.filter(e => e[metric] != null);
    const current = measures.at(-1);
    const previous = measures.at(-2);
    const series = measures.filter(e => e.date >= start).map(e => ({ date: e.date, time: e.time, value: e[metric] }));
    const custom = !['weight', 'muscle', 'fatRate'].includes(metric);
    const target = Number(targets[metric]);
    const goal = custom && Number.isFinite(target) && target > 0 ? [target] : bodyGoal(metric, goalsAt(settings, date));
    return <div className="hr-report">
        <section className="hj-panel hr-lead">
            <div className="hj-row">
                <h2>체성분 변화</h2>
                <div className="hr-filters">
                    <button className="work-primary" onClick={() => open({ kind: 'body', time: seoulTime(), source: 'scale' })}>체중 기록</button>
                    <button className="work-button" onClick={() => open({ kind: 'body', time: seoulTime(), source: 'inbody' })}>인바디 기록</button>
                    <button className="work-button" onClick={onImport}>인바디 파일 가져오기</button>
                </div>
            </div>
            {!!visible.length && <div className="hr-latest" role="group" aria-label="최근 측정 지표">
                {(['weight', 'muscle', 'fat', 'fatRate', 'visceral', 'score'] as Metric[]).map(key => {
                    const last = visible.filter(e => e[key] != null).at(-1);
                    if (!last) return null;
                    return <button key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}>
                        {bodyMetrics[key][0]}
                        <strong>{mark(last[key], bodyMetrics[key][1])}</strong>
                        <small>{last.date}</small>
                    </button>;
                })}
            </div>}
            <div className="hr-filters">
                <select aria-label="체성분 지표" value={metric} onChange={e => setMetric(e.target.value as Metric)}>
                    {metrics.map(key => <option key={key} value={key}>{bodyMetrics[key][0]}</option>)}
                </select>
                <select value={env} aria-label="측정 환경" onChange={e => setEnv(e.target.value)}>
                    <option value="">모든 측정 환경</option>
                    {[...new Set(body.map(environment))].map(s => <option key={s}>{s}</option>)}
                </select>
                {custom && <label>임시 목표선
                    <input type="number" step="any" min="0" placeholder="선택" value={targets[metric] ?? ''}
                        onChange={e => setTargets({ ...targets, [metric]: e.target.value })}/>{unit}
                </label>}
            </div>
            <div className="hj-picks" role="group" aria-label="체성분 조회 기간">
                {periods.map(p => <button key={p} aria-pressed={p === period} onClick={() => setPeriod(p)}>{p}</button>)}
            </div>
            {current && current.date >= start && <div>
                <strong>최근 {label} {mark(current[metric], unit)}</strong>
                {previous && <p>직전 측정({previous.date}) 대비 {signed(current[metric] - previous[metric], unit)}</p>}
                {previous && environment(previous) !== environment(current) && <p>측정 환경이 달라요. 같은 조건을 골라 비교해 보세요.</p>}
            </div>}
            <TrendChart key={metric + period + date + env} title={label}
                start={period === '전체' && series.length ? series[0].date : start}
                end={period === '전체' && series.length ? series.at(-1)!.date : date} series={series}
                unit={unit} goal={goal}/>
        </section>
        <section className="hj-panel hr-entries">
            <h2>측정 기록</h2>
            {visible.length ? visible.reverse().map(e => <button key={e.date + e.id} onClick={() => open(e, e.id, e.date)}>
                <span><small>{e.date}　{e.time}</small>{bodyLine(e, true)}</span><b>수정</b>
            </button>) : <p>조회 기간이나 측정 환경을 바꾸거나 새로 측정한 값을 기록해 보세요.</p>}
        </section>
    </div>;
}

const copyModes = {
    today: '오늘 기록 복사', yesterday: '어제 기록 복사', week: '최근 7일 기록 복사',
    exercise: '운동 기록만 복사', range: '선택 기간 기록 복사',
};
type Mode = keyof typeof copyModes;
export function CopyRecords({ today, date, settings, history, mode = 'today', onClose, ensureRange }: Props & {
    today: string; mode?: Mode; onClose: () => void; ensureRange?:(start:string,end:string)=>Promise<HealthEntry[]>;
}) {
    const [chosen, setChosen] = useState(mode);
    const [start, setStart] = useState(date);
    const [end, setEnd] = useState(date);
    const [selected, setSelected] = useState<Section[]>(mode === 'exercise' ? ['exercise'] : sectionKeys);
    const [notes, setNotes] = useState(false);
    const [loaded, setLoaded] = useState(date+date);
    const [checking, setChecking] = useState(false);
    const [rangeError, setRangeError] = useState('');
    const [status, setStatus] = useState<'copied' | 'failed' | 'pending' | ''>('');
    const preview = useRef<HTMLTextAreaElement>(null);
    const custom = chosen === 'range' || chosen === 'exercise';
    const from = custom ? start : shiftDay(today, chosen === 'week' ? -6 : chosen === 'yesterday' ? -1 : 0);
    const to = custom ? end : chosen === 'yesterday' ? from : today;
    const valid = isScheduleDate(from) && isScheduleDate(to) && from <= to && to <= today;
    const checkRange = valid && custom && ensureRange && loaded!==from+to;
    const text = useMemo(() => valid && !checkRange ? healthCopy(history, settings, from, to, selected, notes, today) : '',
        [valid, checkRange, history, settings, from, to, selected, notes, today]);
    const copy = async () => {
        try {
            setStatus('pending');
            await navigator.clipboard.writeText(text);
            setStatus('copied');
        } catch {
            setStatus('failed');
            preview.current?.focus();
            preview.current?.select();
        }
    };
    return <div className="hr-copy">
        <div className="hj-picks" role="group" aria-label="복사 기간">
            {(Object.keys(copyModes) as Mode[]).map(key => <button type="button" key={key} aria-pressed={key === chosen}
                onClick={() => {
                    setChosen(key);
                    if (key === 'exercise') setSelected(['exercise']);
                    else if (chosen === 'exercise') setSelected(sectionKeys);
                    setStatus('');
                }}>{copyModes[key]}</button>)}
        </div>
        {custom && <div className="hj-fields">
            <label className="hj-field">시작일<input type="date" max={today} value={start} onChange={e => { setStart(e.target.value); setStatus(''); }}/></label>
            <label className="hj-field">종료일<input type="date" min={start} max={today} value={end} onChange={e => { setEnd(e.target.value); setStatus(''); }}/></label>
        </div>}
        <div>
            <h3>복사할 항목</h3>
            <div className="hj-picks" role="group" aria-label="복사할 항목">
                {sectionKeys.map(key => <button type="button" key={key} aria-pressed={selected.includes(key)} onClick={() => {
                    setSelected(s => s.includes(key) ? s.filter(k => k !== key) : [...s, key]);
                    if (chosen === 'exercise' && key !== 'exercise') setChosen('range');
                    setStatus('');
                }}>{sections[key]}</button>)}
            </div>
            <label className="hr-check">
                <input type="checkbox" checked={notes} onChange={e => { setNotes(e.target.checked); setStatus(''); }}/>
                메모, 진료 내용과 측정 환경 포함
            </label>
        </div>
        {checkRange ? <>
            <button className="work-button" disabled={checking} onClick={async()=>{
                setChecking(true);
                setRangeError('');
                try { await ensureRange(from,to);setLoaded(from+to); }
                catch { setRangeError('조회하지 못했어요. 연결을 확인하거나 1년씩 나눠 조회해 주세요.'); }
                finally {setChecking(false);}
            }}>{checking?'조회 중':'선택한 기간 미리보기'}</button>
            {rangeError && <p role="alert">{rangeError}</p>}
        </> : text ? <label>미리보기<textarea rows={9} readOnly value={text} ref={preview}/></label>
            : <p role="alert">{valid ? '복사할 항목을 하나 이상 선택해 주세요.' : '시작일과 종료일을 확인해 주세요.'}</p>}
        <p>미리본 내용만 클립보드에 복사해요. 공유하기 전에 개인정보가 있는지 확인해 주세요.</p>
        <footer>
            <span role="status">{status === 'copied' ? '복사했어요.' : status === 'failed' ? '선택한 글을 직접 복사해 주세요.' : ''}</span>
            <button type="button" onClick={onClose} className="work-button">닫기</button>
            <button type="button" onClick={copy} className="work-primary" disabled={!text || status === 'pending'}>클립보드에 복사</button>
        </footer>
    </div>;
}
