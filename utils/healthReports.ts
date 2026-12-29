import { goalsAt, shiftDay, weekStart, type HealthEntry, type HealthSettings, type HealthInput } from './healthLog.ts';
import { dailyStats, dailySummary } from './healthDaily.ts';
import { exerciseHasWork, exerciseStats, exerciseSummary } from './healthExercise.ts';
import { isScheduleDate } from './scheduleRange.ts';

export type BodyRecord = Extract<HealthEntry, { kind: 'body' }>;
export const bodyMetrics = {
    weight: ['체중', 'kg'], muscle: ['골격근량', 'kg'], fat: ['체지방량', 'kg'],
    fatRate: ['체지방률', '%'], water: ['체수분', 'L'], visceral: ['내장지방 레벨', ''],
    waist: ['허리둘레', 'cm'], bmi: ['BMI', ''], abdomen: ['복부지방률', ''], protein: ['단백질량', 'kg'],
    minerals: ['무기질량', 'kg'], metabolic: ['기초대사량', 'kcal'], score: ['인바디 점수', '점'],
} as const;
export type Metric = keyof typeof bodyMetrics;
export const metrics = Object.keys(bodyMetrics) as Metric[];

// Reuse the same units for new Firestore entries and exports of older records.
const unitMap = {
    water: { ml: 'mL' },
    coffee: { ml: 'mL', caffeine: 'mg', shots: 'shot' },
    meal: { ml: 'mL', protein: 'g', carbs: 'g', fat: 'g', ratio: '%', kcal: 'kcal' },
    sleep: { nap: 'min', condition: '/5', quality: '/5' },
    alcohol: { ml: 'mL', unitMl: 'mL', beerMl: 'mL', abv: '%', beerAbv: '%' },
    pain: { score: '/10' },
    exercise: { minutes: 'min', beforePain: '/10', afterPain: '/10' },
    body: Object.fromEntries(metrics.map(key => [key, bodyMetrics[key][1]])),
};
export function healthMetadata(input: HealthInput) {
    const units = Object.fromEntries(Object.entries(unitMap[input.kind]).filter(([key, unit]) => unit && key in input));
    if (input.kind === 'exercise' && input.moves?.length) {
        const sets = input.moves.flatMap(m => m.sets);
        const setUnits = { kg: 'kg', seconds: 's', duration: 'min', speed: 'km/h', incline: '%', distance: 'km', heartRate: 'bpm' };
        for (const [key, unit] of Object.entries(setUnits)) {
            if (sets.some(set => key in set)) units[key] = unit;
        }
    }
    const estimatedFields = input.kind === 'coffee' && input.caffeine != null ? ['caffeine']
        : input.kind === 'meal' ? ['protein', 'carbs', 'fat', 'kcal'].filter(key => key in units)
        : input.kind === 'alcohol' && input.ml != null && input.abv != null ? ['alcoholGrams'] : [];
    return { units, estimatedFields };
}
export const valueText = (n: number, unit = '') =>
    n == null ? '미기록' : n.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + unit;
export function durationParts(minutes: number) {
    const total = Math.round(minutes);
    const parts: {value: number; unit: string}[] = [];
    if (total >= 60) parts.push({value: Math.floor(total / 60), unit: '시간'});
    if (total % 60 || !total) parts.push({value: total % 60, unit: '분'});
    return parts;
}
export const duration = (minutes?: number) => minutes == null ? '미기록'
    : durationParts(minutes).map(part => part.value + part.unit).join(' ');
export const sortByStamp = (a: HealthEntry, b: HealthEntry) =>
    a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.id.localeCompare(b.id);
export const periodLength = (start: string, end: string) => (Date.parse(end) - Date.parse(start)) / 86400000 + 1;

// 같은 날 여러 번 잰 수치는 하루 평균을 먼저 낸다. 미기록일은 분모에서 제외한다.
export function measure(values: (number | undefined)[]) {
    const numbers = values.filter((x): x is number => Number.isFinite(x));
    const count = numbers.length;
    const total = numbers.reduce((a, b) => a + b, 0);
    return { count, total, mean: count ? total / count : undefined, max: count ? Math.max(...numbers) : undefined };
}
function aggregate(items: Record<string, number>[]) {
    const totals = new Map<string, number>();
    for (const item of items) for (const [key, value] of Object.entries(item)) {
        totals.set(key, (totals.get(key) ?? 0) + value);
    }
    return Array.from(totals);
}

// Keep empty time slots distinct from measured quantities, just as in healthDay.
export function waterByTime(entries: HealthEntry[]) {
    const slots = [0, 6, 12, 18].map(from => ({from, ml: undefined as number | undefined}));
    for (const entry of entries) {
        if (entry.kind !== 'water') continue;
        const slot = slots[Math.floor(Number(entry.time.slice(0, 2)) / 6)];
        if (slot) slot.ml = (slot.ml ?? 0) + entry.ml;
    }
    return slots;
}

export function healthDay(date: string, entries: HealthEntry[]) {
    const exercise = entries.filter(e => e.kind === 'exercise').filter(exerciseHasWork)
        .map(e => ({ ...exerciseStats(e), name: e.name, otherName: e.otherName, time: e.time }));
    const activities = exercise.filter(e => !e.rest);
    const water = measure(entries.filter(e => e.kind === 'water').map(e => e.ml));
    const sleeps = entries.filter(e => e.kind === 'sleep');
    const symptoms = Array.from(new Set(sleeps.flatMap(e => e.symptoms ?? [])));
    const pains = entries.filter(e => e.kind === 'pain');
    const painLevels = (area: string) => {
        const levels = pains.filter(e => e.area === area).map(e => e.score);
        if (area === '왼쪽 무릎') {
            for (const e of activities) {
                if (e.beforePain != null) levels.push(e.beforePain);
                if (e.afterPain != null) levels.push(e.afterPain);
            }
        }
        return measure(levels);
    };
    return {
        date, entries, ...dailyStats(entries), exercise, activities, pains, painLevels, symptoms,
        water: water.count ? water.total : undefined,
        weight: measure(entries.filter(e => e.kind === 'body').map(e => e.weight)).mean,
    };
}

export function dailySeries(history: HealthEntry[], start: string, end: string) {
    const byDate = new Map<string, HealthEntry[]>();
    for (const entry of history) {
        if (entry.date < start || entry.date > end) continue;
        if (!byDate.has(entry.date)) byDate.set(entry.date, []);
        byDate.get(entry.date).push(entry);
    }
    return [...byDate.keys()].sort().map(date => healthDay(date, byDate.get(date).sort(sortByStamp)));
}

export function alcoholStats(history: HealthEntry[], date: string) {
    const monday = weekStart(date);
    const start = shiftDay(date, -29);
    // 30일보다 긴 연속 기록도 세되, 수면과 컨디션은 해당 기간의 음주 다음 날만 본다.
    const relevant = history.filter(e => e.kind === 'alcohol' || (e.kind === 'sleep' && e.date > start));
    const days = dailySeries(relevant, '0001-01-01', date);
    const byDate = new Map(days.map(day => [day.date, day]));
    const marked = days.filter(day => day.date >= start && (day.drank || day.sober));
    const drinking = marked.filter(day => day.drank);
    const nextDays = drinking.filter(day => day.date < date).map(day => byDate.get(shiftDay(day.date, 1)));

    // 미기록이면 연속 일수를 알 수 없다. 명시적으로 금주한 날만 0으로 표시한다.
    const selected = byDate.get(date);
    let streak: number | undefined;
    if (selected?.sober) streak = 0;
    if (selected?.drank) {
        streak = 1;
        while (byDate.get(shiftDay(date, -streak))?.drank) streak++;
    }
    return {
        weekDays: drinking.filter(day => day.date >= monday).length,
        monthDays: drinking.length,
        streak,
        sleep: measure(nextDays.map(day => day?.sleep)),
        condition: measure(nextDays.map(day => day?.condition)),
        weekMarked: marked.filter(day => day.date >= monday).length,
        monthMarked: marked.length,
    };
}

export function summarizePeriod(history: HealthEntry[], settings: HealthSettings, start: string, end: string) {
    const days = dailySeries(history, start, end);
    const activity = days.flatMap(d => d.activities);
    const goalCount = (field: 'water' | 'protein', goal: 'waterGoal' | 'proteinGoal') => {
        const activeDays = days.filter(d => d[field] != null && !goalsAt(settings, d.date).disabled.includes(goal));
        return activeDays.length ? activeDays.filter(d => d[field] >= goalsAt(settings, d.date)[goal]).length : undefined;
    };
    const measured = history.filter(e => e.kind === 'body').filter(e => e.date <= end).sort(sortByStamp).reverse();
    const latest = (key: Metric) => measured.find(e => e[key] != null);
    return {
        start, end, days, length: periodLength(start, end),
        water: measure(days.map(d => d.water)), waterHits: goalCount('water', 'waterGoal'),
        beverages: measure(days.map(d => d.beverages)), caffeine: measure(days.map(d => d.caffeine)),
        protein: measure(days.map(d => d.protein)), proteinHits: goalCount('protein', 'proteinGoal'),
        kcal: measure(days.map(d => d.kcal)), sleep: measure(days.map(d => d.sleep)),
        condition: measure(days.map(d => d.condition)), weight: measure(days.map(d => d.weight)), latest,
        mealDays: days.filter(d => d.entries.some(e => e.kind === 'meal' && e.status !== '미기록')).length,
        skipped: days.reduce((total, d) => total + d.skipped, 0),
        drank: days.filter(d => d.drank).length, sober: days.filter(d => d.sober && !d.drank).length,
        alcohol: measure(days.map(d => d.drank ? d.alcohol : undefined)),
        drinks: aggregate(days.map(d => d.alcoholMl)),
        exerciseDays: days.filter(d => d.exercise.length).length, activeDays: days.filter(d => d.activities.length).length,
        gym: activity.filter(e => e.gym).length, volleyball: activity.filter(e => e.volleyball).length,
        basketball: activity.filter(e => e.basketball).length, rest: days.filter(d => d.exercise.some(e => e.rest)).length,
        minutes: measure(activity.map(e => e.minutes || undefined)), cardio: measure(activity.map(e => e.cardio)).total,
        sets: measure(activity.map(e => e.sets)).total, regions: aggregate(activity.map(e => e.regions)),
        knee: measure(days.map(d => d.painLevels('왼쪽 무릎').mean)),
        kneeMax: measure(days.map(d => d.painLevels('왼쪽 무릎').max)).max,
        leftFoot: measure(days.map(d => d.painLevels('왼쪽 발바닥').mean)),
        rightFoot: measure(days.map(d => d.painLevels('오른쪽 발바닥').mean)),
    };
}
export type Report = ReturnType<typeof summarizePeriod>;

export function exerciseBreakdown(report: Report) {
    const byActivity = new Map<string, number>();
    const days = Array.from({ length: report.length }, (_, index) => {
        const date = shiftDay(report.start, index);
        const day = report.days.find(item => item.date === date);
        let minutes = 0;
        for (const activity of day?.activities ?? []) {
            if (!activity.minutes) continue;
            const name = activity.gym ? '헬스' : activity.otherName || activity.name;
            minutes += activity.minutes;
            byActivity.set(name, (byActivity.get(name) ?? 0) + activity.minutes);
        }
        const sets = day?.activities.reduce((total, item) => total + item.sets, 0);
        const status = day?.activities.length ? '운동' : day?.exercise.some(item => item.rest) ? '휴식'
            : day?.entries.some(entry => entry.kind === 'exercise') ? '예정' : '미기록';
        return { date, minutes: minutes || undefined, sets: sets || undefined, status };
    });
    const descending = (a: [string, number], b: [string, number]) => b[1] - a[1];
    return { days, times: Array.from(byActivity).sort(descending), sets: [...report.regions].sort(descending) };
}

// Report.days is sparse. Keep every weekday in place, even in a partial week.
export function weeklyMeasures(report: Report, settings: HealthSettings, today: string) {
    return Array.from({ length: 7 }, (_, index) => {
        const date = shiftDay(report.start, index);
        const day = report.days.find(d => d.date === date);
        const goals = goalsAt(settings, date);
        function reading(key: 'waterGoal' | 'proteinGoal' | 'sleepGoal', value?: number) {
            const goal = goals.disabled.includes(key) ? undefined : goals[key];
            const state = date > today ? 'future' : goal == null ? 'off' : value == null ? 'missing'
                : value >= goal ? 'met' : 'below';
            return { value: date > today ? undefined : value, goal, state } as const;
        }
        return {
            date,
            water: reading('waterGoal', day?.water),
            protein: reading('proteinGoal', day?.protein),
            sleep: reading('sleepGoal', day?.sleep),
        };
    });
}

// 하루에 여러 번 기록해도 기간 평균에는 그날의 평균을 한 번만 반영한다.
export function painBreakdown(days: ReturnType<typeof dailySeries>, area: string, preferred: string[]) {
    const names = new Set([...preferred, area, ...days.flatMap(d => [
        ...d.pains.map(p => p.area),
        ...(d.activities.some(a => a.beforePain != null || a.afterPain != null) ? ['왼쪽 무릎'] : []),
    ])]);
    const series = days.map(day => ({ date: day.date, ...day.painLevels(area) })).filter(d => d.count);
    const average = measure(series.map(d => d.mean)).mean;
    const peak = measure(series.map(d => d.max)).max;
    const areas = Array.from(names, name => {
        const stats = measure(days.map(d => d.painLevels(name).mean));
        return { name, days: stats.count, average: stats.mean };
    });
    const observations = days.flatMap(d => d.entries).filter((e): e is Extract<HealthEntry, { kind: 'pain' | 'exercise' }> =>
        e.kind === 'pain' ? e.area === area :
            e.kind === 'exercise' && area === '왼쪽 무릎' && e.name !== '휴식' && exerciseHasWork(e)
                && (e.beforePain != null || e.afterPain != null)
    ).reverse();
    return {
        areas, series, average, peak, observations,
        peakDays: series.filter(d => d.max === peak).map(d => d.date),
        count: series.reduce((sum, day) => sum + day.count, 0),
    };
}

// 시점 태그가 있는 관찰만 연결한다. 운동이 여러 건이면 날짜 단위로 한 줄에 모은다.
export function followingDays(history: HealthEntry[], start: string, end: string, area: string) {
    const days = dailySeries(history, shiftDay(start, -1), shiftDay(end, 1));
    const byDate = new Map(days.map(d => [d.date, d]));
    return days.filter(day => day.date <= end && (day.activities.length || day.drank || day.lastCaffeine))
        .flatMap(day => {
            const next = byDate.get(shiftDay(day.date, 1));
            const scores = (timing: '운동 전' | '운동 직후') => {
                const list = day.pains.filter(p => p.area === area && p.timing === timing).map(p => p.score);
                if (area === '왼쪽 무릎') {
                    for (const a of day.activities) {
                        const n = timing === '운동 전' ? a.beforePain : a.afterPain;
                        if (n != null) list.push(n);
                    }
                }
                return list;
            };
            const morning = (next?.pains ?? []).filter(p => p.area === area &&
                (p.timing === '기상 직후' || p.timing === '운동 다음 날 아침')).map(p => p.score);
            if (day.date < start && !morning.length && !next?.entries.some(e => e.kind === 'sleep')) return [];
            return [{ day, next, before: scores('운동 전'), after: scores('운동 직후'), morning }];
        });
}

export function bodyLine(record: BodyRecord, notes = false) {
    return [
        record.source === 'inbody' ? '인바디' : '체중계',
        ...metrics.filter(key => record[key] != null).map(key => bodyMetrics[key][0] + ' ' + valueText(record[key], bodyMetrics[key][1])),
        notes && record.conditions?.join(', '), notes && record.device, notes && record.note,
    ].filter(Boolean).join(' · ');
}

export const sections = {
    basic: '기본 정보', sleep: '수면 및 컨디션', water: '수분 및 카페인', meal: '식단',
    exercise: '운동', pain: '통증 및 회복', alcohol: '음주', body: '체성분',
};
export type Section = keyof typeof sections;
export const sectionKeys = Object.keys(sections) as Section[];
function dailyDetails(day: ReturnType<typeof healthDay>, settings: HealthSettings, selected: Section[], notes: boolean) {
    const { date, entries } = day;
    const goals = goalsAt(settings, date);
    const goal = (name: 'waterGoal' | 'proteinGoal') => goals.disabled.includes(name) ? '' : ' / ' + valueText(goals[name]);
    const parts = [date.replaceAll('-', '.') + ' ' + '일월화수목금토'[new Date(date).getUTCDay()] + '요일'];
    const write = (key: Section, lines: string[]) => {
        if (selected.includes(key)) parts.push('■ ' + sections[key] + '\n' + (lines.filter(Boolean).join('\n') || '미기록'));
    };
    const lines = (kind: 'sleep' | 'coffee' | 'pain' | 'alcohol' | 'meal') => entries.flatMap(e =>
        e.kind === kind ? [e.time + ' ' + dailySummary(e, notes)] : []);
    write('sleep', lines('sleep'));
    write('water', [
        '순수 물 ' + (day.water == null ? '미기록' : valueText(day.water) + goal('waterGoal') + 'mL'),
        '전체 음료 ' + valueText(day.beverages, 'mL'),
        day.cups != null && '커피 ' + valueText(day.cups, '잔'),
        day.caffeine != null && '예상 카페인 ' + valueText(day.caffeine, 'mg'),
        day.lastCaffeine && '마지막 카페인 ' + day.lastCaffeine, ...lines('coffee'),
    ]);
    const meals = entries.filter(e => e.kind === 'meal');
    write('meal', meals.length ? [
        ...lines('meal'),
        ...['아침', '점심', '저녁'].filter(meal => !meals.some(e => e.meal === meal)).map(meal => meal + ' 미기록'),
        day.protein != null && '기록된 단백질 ' + valueText(day.protein) + goal('proteinGoal') + 'g',
        day.kcal != null && '기록된 식사 기준 약 ' + valueText(day.kcal, 'kcal'),
    ] : []);
    write('exercise', entries.filter(e => e.kind === 'exercise').filter(exerciseHasWork)
        .map(e => e.time + ' ' + exerciseSummary(e, selected.includes('pain'), notes)));
    const painDetails = lines('pain');
    if (!selected.includes('exercise')) {
        for (const a of day.activities) {
            if (a.beforePain != null) painDetails.push(a.time + ' 운동 전 왼쪽 무릎 ' + a.beforePain + '/10');
            if (a.afterPain != null) painDetails.push(a.time + ' 운동 후 왼쪽 무릎 ' + a.afterPain + '/10');
        }
    } else if (!painDetails.length && day.activities.some(a => a.beforePain != null || a.afterPain != null)) {
        painDetails.push('운동 전후 통증은 운동 항목에 기록');
    }
    write('pain', painDetails);
    write('alcohol', lines('alcohol'));
    write('body', entries.filter(e => e.kind === 'body').map(e => e.time + ' ' + bodyLine(e, notes)));
    return parts.join('\n\n');
}

function summaryText(report: Report, selected: Section[]) {
    const lines: string[] = [];
    function addMean(label: string, stats: ReturnType<typeof measure>, unit: string, sum = false) {
        if (!stats.count) return;
        const format = (n: number) => unit === '분' ? duration(n) : valueText(n, unit);
        const total = sum ? ', 총 ' + format(stats.total) : '';
        lines.push(label + ' 평균 ' + format(stats.mean) + total + ' (' + report.length + '일 중 ' + stats.count + '일 기록)');
    }
    if (selected.includes('sleep')) {
        addMean('야간 수면', report.sleep, '분');
        addMean('컨디션', report.condition, '/5');
    }
    if (selected.includes('water')) {
        addMean('순수 물', report.water, 'mL', true);
        addMean('전체 음료', report.beverages, 'mL', true);
        addMean('예상 카페인', report.caffeine, 'mg', true);
        if (report.waterHits != null) lines.push('물 목표 달성 ' + report.waterHits + '일');
    }
    if (selected.includes('meal')) {
        addMean('단백질', report.protein, 'g', true);
        if (report.proteinHits != null) lines.push('단백질 목표 달성 ' + report.proteinHits + '일');
        if (report.mealDays) lines.push('결식 ' + report.skipped + '회');
    }
    if (selected.includes('exercise') && report.exerciseDays) {
        lines.push('운동 ' + report.activeDays + '일 · 휴식 ' + report.rest + '일',
            '헬스 ' + report.gym + '회 · 배구 ' + report.volleyball + '회 · 농구 지도 ' + report.basketball + '회');
        if (report.minutes.count) lines.push('총운동 시간 ' + duration(report.minutes.total));
        if (report.sets) lines.push('근력운동 ' + report.sets + '세트');
        if (report.cardio) lines.push('유산소 ' + duration(report.cardio));
    }
    if (selected.includes('pain')) {
        addMean('왼쪽 무릎 통증', report.knee, '/10');
        addMean('왼쪽 발바닥 통증', report.leftFoot, '/10');
        addMean('오른쪽 발바닥 통증', report.rightFoot, '/10');
    }
    if (selected.includes('alcohol') && (report.drank || report.sober)) {
        lines.push('음주 ' + report.drank + '일 · 금주 ' + report.sober + '일');
        if (report.alcohol.count) lines.push('기록된 순수 알코올 약 ' + valueText(report.alcohol.total, 'g'));
    }
    if (selected.includes('body')) addMean('체중', report.weight, 'kg');
    return lines.length ? '■ 기간 요약\n' + lines.join('\n') : '';
}

export function healthCopy(history: HealthEntry[], settings: HealthSettings, start: string, end: string,
    selected: Section[], notes = false, today?: string) {
    if (!selected.length || !isScheduleDate(start) || !isScheduleDate(end) || start > end) return '';
    const report = summarizePeriod(history, settings, start, end);
    const title = report.length > 1 ? '[건강 기록] ' + start + ' ~ ' + end
        : start === today ? '[오늘의 건강 기록]' : '[건강 기록]';
    const parts = [title];
    if (selected.includes('basic')) {
        const weight = report.latest('weight');
        const atEnd = goalsAt(settings, end);
        parts.push(['■ 기본 정보', '키 ' + valueText(atEnd.height, 'cm'),
            weight && '최근 체중 ' + valueText(weight.weight, 'kg') + ' (' + weight.date + ')',
            atEnd.purposes.length && '현재 목표 ' + atEnd.purposes.join(' / ')].filter(Boolean).join('\n'));
    }
    if (selected.some(k => k !== 'basic')) {
        if (report.length > 1) parts.push(summaryText(report, selected));
        // 긴 기간은 기록일만 열거한다. 선택하지 않은 항목의 존재가 날짜로 노출되지 않도록 한다.
        const showAll = report.length <= 7;
        const days = showAll ? Array.from({ length: report.length }, (_, offset) => {
            const date = shiftDay(start, offset);
            return report.days.find(d => d.date === date) ?? healthDay(date, []);
        }) : report.days;
        let included = 0;
        for (const day of days) {
            const relevant = day.entries.some(e => e.kind === 'coffee' ? selected.includes('water')
                : e.kind === 'exercise' ? selected.includes('exercise') && exerciseHasWork(e)
                : selected.includes(e.kind)) || (selected.includes('water') && day.beverages != null)
                || (selected.includes('pain') && day.activities.some(a => a.beforePain != null || a.afterPain != null));
            if (relevant) {
                parts.push(dailyDetails(day, settings, selected, notes));
                included++;
            }
            else if (showAll) parts.push(day.date + ' 미기록');
        }
        if (!showAll && !included) parts.push('선택한 항목에 기록이 없어요.');
    }
    return parts.filter(Boolean).join('\n\n');
}
