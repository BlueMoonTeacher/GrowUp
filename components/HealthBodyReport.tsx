import React, { useId, useMemo, useRef, useState } from 'react';
import { goalsAt, seoulTime, shiftDay, type HealthEntry, type HealthInput, type HealthSettings } from '../utils/healthLog';
import { bodyMetrics, metrics, valueText, type BodyRecord, type Metric } from '../utils/healthReports';
import {
    bodyChange, bodyGoal, bodySeries, bodyTicks, environment, periods, startForPeriod, type Period,
} from '../utils/healthBodyReport';
import { HealthDialog } from './HealthEditor';
import HealthSymbol from './HealthSymbol';
import './HealthBodyReport.css';

type Props = {
    date: string;
    history: HealthEntry[];
    settings: HealthSettings;
    open: (entry: HealthInput, id?: string, date?: string) => void;
    initialMetric?: Metric;
    onImport: () => void;
    busy: boolean;
    saveSettings: (patch: Partial<HealthSettings>) => Promise<void>;
};
const defaults: Metric[] = ['weight', 'muscle', 'fat', 'fatRate', 'score'];
const groups: [string, Metric[]][] = [
    ['체중과 근육', ['weight', 'muscle', 'fat', 'fatRate']],
    ['체형과 지방', ['bmi', 'waist', 'visceral', 'abdomen']],
    ['체성분', ['water', 'protein', 'minerals']],
    ['기타 지표', ['metabolic', 'score']],
];
const colors: Partial<Record<Metric, string>> = {
    muscle: '#2c6ba5', fat: '#b36224', fatRate: '#a84d60', score: '#7354a0', water: '#147697', visceral: '#a75032',
};
const tint = (key: Metric) => ({ '--hb-ink': colors[key] || '#087564' } as React.CSSProperties);
const sourceName = (record: BodyRecord) => record.source === 'inbody' ? '인바디' : '체중계';
const monthDay = (date: string) => date.slice(5).replace('-', '.');
const fullDate = (date: string) => date.replaceAll('-', '.');
const stamp = (e: BodyRecord) => Date.parse(e.date + 'T' + e.time + ':00Z');
const format = (e: BodyRecord, key: Metric) => valueText(e[key], bodyMetrics[key][1]);
const icons = {
    down: 'M5 9l7 7 7-7', plus: 'M12 5v14M5 12h14',
    upload: 'M12 15V3m-5 5 5-5 5 5M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
    adjust: 'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
    edit: 'M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15l-1 5h1ZM13 6l4 4',
};
function Icon({ name }: { name: keyof typeof icons }) {
    return <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none"
        stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9"><path d={icons[name]}/></svg>;
}

function ChooseMetrics({ pins, busy, saveSettings, onClose }: Pick<Props, 'busy' | 'saveSettings'> & {
    pins: Metric[]; onClose: (keys?: Metric[]) => void;
}) {
    const [draft, setDraft] = useState(pins);
    const [error, setError] = useState(false);
    async function apply() {
        try {
            await saveSettings({ bodyPins: draft });
            onClose(draft);
        } catch { setError(true); }
    }
    return <HealthDialog title="지표 선택" busy={busy} onClose={() => onClose()}>
        <form className="hb-picker" onSubmit={e => { e.preventDefault(); void apply(); }}>
            <p>표시할 지표를 원하는 순서로 최대 5개까지 골라 주세요. 측정값이 없는 지표는 숨겨요.</p>
            {groups.map(([title, keys]) => <fieldset key={title} disabled={busy}>
                <legend>{title}</legend>
                <div>{keys.map(key => {
                    const index = draft.indexOf(key);
                    return <button type="button" key={key} aria-pressed={index !== -1}
                        disabled={index === -1 && draft.length === 5}
                        onClick={() => setDraft(index === -1 ? [...draft, key] : draft.filter(k => k !== key))}>
                        <span aria-hidden="true">{index !== -1 && index + 1}</span>{bodyMetrics[key][0]}
                    </button>;
                })}</div>
            </fieldset>)}
            {error && <p role="alert">지표 선택을 저장하지 못했어요. 다시 시도해 주세요.</p>}
            <footer>
                <button type="button" className="hj-text" onClick={() => setDraft(defaults)} disabled={busy}>기본값</button>
                <button type="button" className="work-button" onClick={() => setDraft([])} disabled={busy}>모두 해제</button>
                <button type="submit" className="work-primary" disabled={!draft.length || busy}>{draft.length}개 적용</button>
            </footer>
        </form>
    </HealthDialog>;
}

function Sparkline({ points, metric }: { points: BodyRecord[]; metric: Metric }) {
    if (points.length < 2) return <span/>;
    const values = points.map(p => p[metric]);
    const lo = Math.min(...values), hi = Math.max(...values);
    const path = values.map((v, i) => (i ? 'L' : 'M') + (i * 100 / (values.length - 1)) + ' ' +
        (hi === lo ? 12 : 21 - (v - lo) / (hi - lo) * 18)).join(' ');
    return <svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">
        <path d={path} stroke="currentColor" strokeWidth="1.8" vectorEffect="non-scaling-stroke"
            strokeLinecap="round" strokeLinejoin="round" fill="none"/>
    </svg>;
}

function MetricRow({ metric, data: { current, previous, points }, selected, latestDate, choose }: {
    metric: Metric; data: ReturnType<typeof bodySeries>; selected: boolean; latestDate: string; choose: () => void;
}) {
    const [name, unit] = bodyMetrics[metric];
    const delta = previous && bodyChange(current[metric], previous[metric], metric);
    return <button style={tint(metric)} aria-pressed={selected} onClick={choose}>
        <span className="hb-key">{name}{current && current.date !== latestDate && <small>{fullDate(current.date)}</small>}</span>
        <Sparkline points={points} metric={metric}/>
        {current ? <strong>{valueText(current[metric])}<small>{unit}</small></strong> : <small>미기록</small>}
        <span className="hb-delta" title={previous ? fullDate(previous.date) + ' ' + previous.time + ' 대비' : undefined}>
            {delta || '—'}
        </span>
    </button>;
}

function BodyChart({ metric, data: { points, previous }, start, end, goal }: {
    metric: Metric; data: ReturnType<typeof bodySeries>; start: string; end: string; goal: number[];
}) {
    const [cursor, setCursor] = useState<number>();
    const fillId = useId();
    if (!points.length) return <p className="hb-empty">이 기간에 측정한 {bodyMetrics[metric][0]} 수치가 없어요.</p>;
    const ticks = bodyTicks([...points.map(p => p[metric]), ...goal], metric);
    const bottom = ticks[0], top = ticks.at(-1)!;
    const y = (value: number) => (top - value) * 100 / (top - bottom);
    const sameDay = start === end;
    const from = sameDay ? stamp(points[0]) : Date.parse(start);
    const to = sameDay ? stamp(points.at(-1)!) : Date.parse(end) + 86400000;
    const dots = points.map((p, i) => ({
        x: to === from ? points.length === 1 ? 50 : i * 100 / (points.length - 1) : 100 * (stamp(p) - from) / (to - from),
        y: y(p[metric]),
    }));
    const last = points.length - 1;
    const index = Math.min(cursor ?? last, last);
    const current = points[index], dot = dots[index];
    const before = index === last ? previous : points[index - 1];
    const count = Math.min(5, Math.round((to - from) / 86400000));
    const labels = sameDay ? [points[0].time, points.at(-1)!.time] :
        Array.from({ length: count }, (_, i) => {
            const date = new Date(from + (to - from - 1) * i / (count - 1)).toISOString().slice(0,10);
            return start.slice(0,4) === end.slice(0,4) ? monthDay(date) : fullDate(date).slice(2);
        });
    const line = 'M' + dots.map(p => p.x + ' ' + p.y).join('L');
    function inspect(e: React.PointerEvent<HTMLDivElement>) {
        const box = e.currentTarget.getBoundingClientRect();
        const x = 100 * (e.clientX - box.left) / box.width;
        setCursor(dots.reduce((nearest, p, i) => Math.abs(p.x - x) < Math.abs(dots[nearest].x - x) ? i : nearest, 0));
    }
    return <figure className="hb-figure">
        <figcaption>
            <strong>{valueText(current[metric])}<small>{bodyMetrics[metric][1]}</small></strong>
            <span>{fullDate(current.date)} {current.time}</span>
            {goal.length > 0 && <span className="hb-goal">목표 {goal.map(g => valueText(g)).join('–')}{bodyMetrics[metric][1]}</span>}
        </figcaption>
        <div className="hb-graph">
            <div className="hb-axis">{ticks.map(tick => <span key={tick}>{valueText(tick)}</span>)}</div>
            <div className="hb-plot" role="slider" tabIndex={0} aria-label={bodyMetrics[metric][0] + ' 변화'}
                aria-valuemin={1} aria-valuemax={points.length} aria-valuenow={index + 1}
                aria-valuetext={current.date + ' ' + current.time + ' ' + format(current, metric)}
                onPointerDown={inspect} onPointerMove={inspect}
                onPointerLeave={e => {if (e.pointerType === 'mouse') setCursor(undefined);}}
                onKeyDown={e => {
                    const next = { ArrowLeft: index-1, ArrowDown: index-1, ArrowRight: index+1, ArrowUp: index+1, Home: 0, End: last }[e.key];
                    if (next != null) { e.preventDefault(); setCursor(Math.min(last, Math.max(0, next))); }
                }}>
                <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
                    <defs><linearGradient id={fillId} x2="0" y2="1">
                        <stop stopColor="currentColor" stopOpacity=".15"/><stop offset="1" stopColor="currentColor" stopOpacity=".01"/>
                    </linearGradient></defs>
                    {ticks.map(t => <path key={t} d={'M0 ' + y(t) + 'H100'} stroke="#e0ebe6" vectorEffect="non-scaling-stroke"/>)}
                    {goal.length > 1 && <rect y={y(goal[1])} width="100" height={y(goal[0])-y(goal[1])} fill="#e6f5eb"/>}
                    {goal.map(g => <path key={g} d={'M0 ' + y(g) + 'H100'} stroke="#65a68a" strokeDasharray="5 4" vectorEffect="non-scaling-stroke"/>)}
                    <path d={line + ' V100 H' + dots[0].x + 'Z'} fill={'url(#' + fillId + ')'}/>
                    <path d={line} fill="none" stroke="currentColor" strokeWidth="2.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round"/>
                    <path d={'M' + dot.x + ' ' + dot.y + 'V100'} stroke="currentColor" opacity=".5" strokeDasharray="3 4" vectorEffect="non-scaling-stroke"/>
                </svg>
                {dots.map((p, i) => (dots.length < 80 || index === i) &&
                    <i key={i} data-current={index === i} style={{top:p.y + '%',left:p.x + '%'}}/>)}
            </div>
            <div className="hb-labels">{[...new Set(labels)].map(label => <span key={label}>{label}</span>)}</div>
        </div>
        <div className="hb-compare">
            {before ? <>
                <span>{fullDate(before.date)} {before.time} 대비</span>
                <b>{bodyChange(current[metric], before[metric], metric)}</b>
                {environment(before) !== environment(current) && <span className="hb-warning">측정 조건이 달라요.</span>}
            </> : <span>{index === 0 && last ? '조회 기간의 첫 측정' : '첫 측정'}</span>}
        </div>
    </figure>;
}

function Reading({ entry, pins, open }: { entry: BodyRecord; pins: Metric[]; open: Props['open'] }) {
    const [expanded, setExpanded] = useState(false);
    const stampLabel = fullDate(entry.date) + ' ' + entry.time;
    const extra = groups.map(([title, keys]) => ({ title, keys: keys.filter(k => entry[k] != null && !pins.includes(k)) }))
        .filter(group => group.keys.length);
    return <div className="hb-entry">
        <button type="button" className="hb-summary" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            <span className="hb-when">
                <b>{fullDate(entry.date)}</b><small>{entry.time}</small><small>{sourceName(entry)}</small>
            </span>
            <span className="hb-values">
                {pins.map(key => <span key={key}>
                    <small>{bodyMetrics[key][0]}</small>
                    <b>{entry[key] == null ? '—' : format(entry,key)}</b>
                </span>)}
            </span>
            <span className="hb-expand"><span className="sr-only">{expanded ? '상세 닫기' : '상세 보기'}</span><Icon name="down"/></span>
        </button>
        {expanded && <div className="hb-detail">
            {extra.length > 0 && <div className="hb-additional">{extra.map(({ title, keys }) =>
                <section key={title}><h4>{title}</h4>
                    <dl>{keys.map(key => <div key={key}><dt>{bodyMetrics[key][0]}</dt><dd>{format(entry,key)}</dd></div>)}</dl>
                </section>
            )}</div>}
            <div className="hb-meta">
                <div><span>{environment(entry)}{entry.photo && ' · 사진 있음'}</span>
                    {entry.note && <p>{entry.note}</p>}</div>
                <button type="button" className="work-button" aria-label={stampLabel + ' 측정 기록 수정'}
                    onClick={() => open(entry, entry.id, entry.date)}><Icon name="edit"/>수정</button>
            </div>
        </div>}
    </div>;
}

function Readings({ records, pins, open }: { records: BodyRecord[]; pins: Metric[]; open: Props['open'] }) {
    const [count, setCount] = useState(5);
    return <section className="hj-panel hb-history" style={{ '--hb-count': pins.length } as React.CSSProperties}>
        <h2>측정 기록 <small>{records.length}건</small></h2>
        <div className="hb-table-head" aria-hidden="true">
            <span>측정 일시</span>
            {pins.map(key => <span key={key}>{bodyMetrics[key][0]}</span>)}
        </div>
        {records.slice(-count).reverse().map(entry => <Reading key={entry.date + entry.id} entry={entry} pins={pins} open={open}/>)}
        {count < records.length && <button className="hb-more" onClick={() => setCount(c => c + 10)}>
            이전 기록 더 보기 <Icon name="down"/>
        </button>}
    </section>;
}

export default function BodyReport({ date, history, settings, open, initialMetric, onImport, busy, saveSettings }: Props) {
    const body = useMemo(() => history.filter((e): e is BodyRecord => e.kind === 'body' && e.date <= date)
        .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) ||
            (a.createdAt ?? 0) - (b.createdAt ?? 0) || a.id.localeCompare(b.id)), [history, date]);
    const [period, setPeriod] = useState<Period>(() =>
        initialMetric || (body.length && body.at(-1)!.date < shiftDay(date,-364)) ? '전체' : '최근 1년');
    const [source, setSource] = useState(initialMetric ? 'inbody' : '');
    const [selected, select] = useState<Metric | undefined>(initialMetric);
    const chart = useRef<HTMLElement>(null);
    const [picking, setPicking] = useState(false);
    const [targets, setTargets] = useState<Partial<Record<Metric, string>>>({});
    const filters = useMemo(() => {
        const options = new Map([['', '모든 측정 환경']]);
        for (const e of body) options.set(e.source, sourceName(e));
        const detailed = new Set(body.filter(e => e.device || e.conditions?.length).map(e => e.source));
        for (const e of body) {
            if (!detailed.has(e.source)) continue;
            const label = environment(e);
            options.set('env:' + label, label === sourceName(e) ? label + ' · 조건 미입력' : label);
        }
        return options;
    }, [body]);
    const filter = filters.has(source) ? source : '';
    const records = body.filter(e => !filter || filter === e.source || filter === 'env:' + environment(e));
    const start = startForPeriod(date, period, records[0]?.date);
    const visible = records.filter(e => e.date >= start);
    const latest = visible.at(-1);
    const available = metrics.filter(key => visible.some(e => e[key] != null));
    const pins = (settings.bodyPins ?? defaults).filter(key => available.includes(key));
    const keys = pins.length ? pins : available.slice(0, 5);
    const metric = selected ?? keys[0] ?? 'weight';
    const [label, unit] = bodyMetrics[metric];
    const data = bodySeries(records, metric, start);
    const custom = !['weight', 'muscle', 'fatRate'].includes(metric);
    const target = Number(targets[metric]);
    const goal = custom && Number.isFinite(target) && target > 0 ? [target] : bodyGoal(metric, goalsAt(settings, date));
    const chartKey = metric + period + date + filter;
    function focusMetric(key: Metric) {
        select(key);
        requestAnimationFrame(() => {
            const plot = chart.current;
            const scroller = plot?.closest('.hj-scroll');
            if (!scroller || plot.getBoundingClientRect().bottom <= scroller.getBoundingClientRect().bottom) return;
            plot.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        });
    }
    const ranges = <div className="hb-ranges" role="group" aria-label="체성분 조회 기간">
        {periods.map(p => <button key={p} aria-label={p} aria-pressed={p === period}
            onClick={() => setPeriod(p)}>{p.replace('최근 ', '')}</button>)}
    </div>;
    return <div className="hb-report">
        <section className="hj-panel hb-paper">
            <header className="hb-bar">
                <h2><HealthSymbol name="body"/>체성분 변화</h2>
                {body.length > 0 && <select aria-label="측정 환경" className="hb-source" value={filter}
                    onChange={e => { setSource(e.target.value); select(undefined); }}>
                    {[...filters].map(([value, title]) => <option key={value} value={value}>{title}</option>)}
                </select>}
                <div className="hb-actions">
                    <button className="work-button" aria-label="인바디 파일 가져오기" onClick={onImport}>
                        <Icon name="upload"/><span><span className="hb-source-name">인바디 </span>파일 가져오기</span>
                    </button>
                    <button className="work-button" onClick={() => open({ kind: 'body', time: seoulTime(), source: 'scale' })}>
                        체중 기록
                    </button>
                    <button className="work-primary" onClick={() => open({ kind: 'body', time: seoulTime(), source: 'inbody' })}>
                        <Icon name="plus"/>인바디 기록
                    </button>
                </div>
            </header>
            {!latest ? <div className="hb-nodata">
                {body.length > 0 && ranges}
                <HealthSymbol name="body"/>
                <h3>{body.length ? '이 기간에는 측정 기록이 없어요.' : '첫 측정을 기록해 보세요.'}</h3>
                {body.length ? <button className="hj-text" onClick={() => { setPeriod('전체'); setSource(''); select(undefined); }}>
                    전체 기록 보기
                </button> : <p>체중만 입력하거나 인바디 엑셀 파일로 지난 측정을 한 번에 불러올 수 있어요.</p>}
            </div> : <div className="hb-overview" data-compact={keys.length < 3}>
                <section className="hb-summary-list">
                    <div className="hb-line">
                        <h3>최근 측정 <small>{fullDate(latest.date)}</small></h3>
                        <button className="hj-text" onClick={() => setPicking(true)}><Icon name="adjust"/>지표 선택</button>
                    </div>
                    <div className="hb-rows" role="group" aria-label="최근 측정 지표">
                        {keys.map(key => <MetricRow key={key} metric={key} selected={metric === key}
                            choose={() => focusMetric(key)} data={bodySeries(records, key, start)} latestDate={latest.date}/>)}
                    </div>
                    {!pins.length && settings.bodyPins && <p className="hb-substitute">
                        선택한 지표의 값이 없어 이 기간에 측정한 항목을 표시했어요.
                    </p>}
                </section>
                <section className="hb-chart" style={tint(metric)} ref={chart}>
                    <div className="hb-line">
                        <label className="hb-metric">{label}<Icon name="down"/>
                            <select aria-label="체성분 지표" value={metric} onChange={e => select(e.target.value as Metric)}>
                                {groups.map(([title, items]) => <optgroup key={title} label={title}>
                                    {items.map(key => <option key={key} value={key}>{bodyMetrics[key][0]}</option>)}
                                </optgroup>)}
                            </select>
                        </label>
                        {ranges}
                    </div>
                    <BodyChart key={chartKey} metric={metric} data={data} goal={goal}
                        start={period === '전체' && data.points.length ? data.points[0].date : start}
                        end={period === '전체' && data.current ? data.current.date : date}/>
                    {custom && <label className="hb-target">임시 목표선
                        <input type="number" inputMode="decimal" step="any" min="0" placeholder="입력" value={targets[metric] ?? ''}
                            onChange={e => setTargets({ ...targets, [metric]: e.target.value })}/>{unit}
                    </label>}
                </section>
            </div>}
        </section>
        {!!latest && <Readings key={date + period + filter} records={visible} pins={keys} open={open}/>}
        {picking && <ChooseMetrics pins={settings.bodyPins ?? (keys.length ? keys : defaults)} saveSettings={saveSettings} busy={busy}
            onClose={chosen => {
                if (chosen) select(chosen.includes(metric) && available.includes(metric) ? metric : chosen.find(key => available.includes(key)));
                setPicking(false);
            }}/>}
    </div>;
}
