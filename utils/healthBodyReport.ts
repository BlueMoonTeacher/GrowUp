import { shiftDay, type HealthSettings } from './healthLog.ts';
import { bodyMetrics, valueText, type BodyRecord, type Metric } from './healthReports.ts';

export const periods = ['최근 7일', '최근 30일', '최근 3개월', '최근 6개월', '최근 1년', '전체'] as const;
export type Period = typeof periods[number];

export function startForPeriod(date: string, period: Period, first = date): string {
    if (period === '전체') return first;
    if (period === '최근 7일') return shiftDay(date, -6);
    if (period === '최근 30일') return shiftDay(date, -29);

    // 기준일을 포함하고, 이전 달에 같은 일이 없으면 그 달 말일의 다음 날부터 센다.
    const [year, month, day] = date.split('-').map(Number);
    const offset = { '최근 3개월': 3, '최근 6개월': 6, '최근 1년': 12 }[period];
    const monthIndex = month - 1 - offset;
    const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, monthIndex, Math.min(day, lastDay) + 1)).toISOString().slice(0, 10);
}

export function environment(record: BodyRecord): string {
    const conditions = [...(record.conditions ?? [])].sort();
    return [record.source === 'inbody' ? '인바디' : '체중계', record.device, ...conditions].filter(Boolean).join(' · ');
}

export function bodyGoal(metric: Metric, settings: HealthSettings): number[] {
    const { disabled, minWeight, maxWeight, muscleGoal, fatGoal } = settings;
    if (metric === 'weight' && !disabled.includes('minWeight') && !disabled.includes('maxWeight')) {
        return minWeight === maxWeight ? [minWeight] : [minWeight, maxWeight];
    }
    if (metric === 'muscle' && !disabled.includes('muscleGoal')) return [muscleGoal];
    if (metric === 'fatRate' && !disabled.includes('fatGoal')) return [fatGoal];
    return [];
}

// 호출부에서 측정 시각순 정렬과 종료일 및 측정 환경 필터를 적용한다.
// 직전 측정은 조회 시작일보다 앞설 수 있지만, 현재 값이 없는 기간에는 비교하지 않는다.
export function bodySeries(
    records: BodyRecord[],
    metric: Metric,
    start: string,
): { points: BodyRecord[]; previous?: BodyRecord; current?: BodyRecord } {
    const measured = records.filter((record) => Number.isFinite(record[metric]) && record[metric] >= 0);
    const points = measured.filter((record) => record.date >= start);
    return { points, current: points.at(-1), previous: points.length ? measured.at(-2) : undefined };
}

export function bodyChange(current: number, previous: number, metric: Metric): string {
    if (!Number.isFinite(current) || !Number.isFinite(previous)) return '미기록';
    const difference = current - previous;
    const amount = Math.round(Math.abs(difference) * 100) / 100;
    if (!amount) return '변화 없음';
    const unit = metric === 'fatRate' ? '%p' : bodyMetrics[metric][1];
    return (difference > 0 ? '+' : '−') + valueText(amount, unit);
}

// 기간 비교는 직전값과 달리 조회 시작일 이전의 측정값을 사용하지 않는다.
export function periodComparison(points: BodyRecord[], metric: Metric) {
    if (points.length < 2) return undefined;
    const first = points[0], last = points.at(-1)!;
    return {
        change: bodyChange(last[metric], first[metric], metric),
        differentEnvironment: environment(first) !== environment(last),
    };
}

export function bodyTicks(values: number[], metric: Metric): number[] {
    // 작은 비율 변화는 0.01 단위로, 점수와 레벨은 정수로 표시한다.
    const precision = metric === 'abdomen' || metric === 'minerals' ? 100
        : metric === 'visceral' || metric === 'score' || metric === 'metabolic' ? 1 : 10;
    let min = Infinity;
    let max = 0;
    for (const value of values) {
        if (!Number.isFinite(value) || value < 0) continue;
        min = Math.min(min, value * precision);
        max = Math.max(max, value * precision);
    }
    if (!Number.isFinite(min)) min = 0;

    // 실측치와 목표를 함께 담고 양 끝에 여유가 생기는 가장 작은 눈금 간격을 고른다.
    const padding = Math.max((max - min) * 0.08, 0.25);
    const low = Math.max(0, min - padding);
    const high = max + padding;
    const minimum = Math.max(metric === 'metabolic' ? 10 : 1, (high - low) / 4);
    const magnitude = 10 ** Math.floor(Math.log10(minimum));
    const steps = [1, 2, 2.5, 5, 10, 20].map((n) => n * magnitude);
    const step = steps.find((n) => n >= minimum && Number.isInteger(n) &&
        Math.floor(low / n) * n + 4 * n >= high)!;
    const first = Math.max(0, Math.round((min + max) / (2 * step)) - 2) * step;
    return Array.from({ length: 5 }, (_, i) => (first + i * step) / precision);
}
