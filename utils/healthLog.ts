import { isScheduleDate, shiftScheduleDate } from './scheduleRange.ts';
import { readDaily, painAreas, type DailyInput } from './healthDaily.ts';
import { cleanLibrary, readExercise, exerciseStats, type ExerciseInput, type ExerciseLibrary } from './healthExercise.ts';

export const shiftDay = shiftScheduleDate;
export function weekStart(date: string) {
    return shiftDay(date, -((new Date(date).getUTCDay() + 6) % 7));
}
export function weekThrough(date: string, today: string) {
    const sunday = shiftDay(weekStart(date), 6);
    return sunday < today ? sunday : today;
}
const dateFormat = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});
const timeFormat = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Seoul',
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
});
export const seoulDate = (date = new Date()) => dateFormat.format(date);
export const seoulTime = (date = new Date()) => timeFormat.format(date);

export const purposes = [
    '골격근량 회복 및 증가',
    '체지방 감량',
    '어깨와 등 근육 발달',
    '복부 체지방 관리',
    '배구 경기력 향상',
    '스파이크 파워 향상',
    '하체 근력 및 심폐지구력 향상',
    '왼쪽 무릎 상태 관리',
    '족저근막 통증 재발 관리',
];
export const goalDefaults = {
    waterGoal: 1500,
    proteinGoal: 120,
    caffeineGoal: 300,
    sleepGoal: 450,
    gymGoal: 3,
    volleyballGoal: 1,
    minWeight: 72,
    maxWeight: 74,
    muscleGoal: 35,
    fatGoal: 15,
};
type Goals = typeof goalDefaults & { disabled: string[] };
export type HealthSettings = Goals & {
    height: number;
    cupMl: number;
    coffeeMl: number;
    shots: number;
    mgPerShot: number;
    purposes: string[];
    painAreas: string[];
    favorites: DailyInput[];
    bodyPins?: (typeof bodyKeys)[number][];
    hidden: string[];
    schoolLunch: boolean;
    vacations: { start: string; end: string }[];
    library?: ExerciseLibrary;
    calendar: boolean;
    reminder: number;
    versions: Record<string, Goals>;
};
export const defaultHealthSettings: HealthSettings = {
    ...goalDefaults,
    height: 179,
    cupMl: 250,
    coffeeMl: 350,
    shots: 2,
    mgPerShot: 63,
    disabled: [],
    purposes,
    painAreas: painAreas.slice(0, 3),
    favorites: [],
    hidden: [],
    schoolLunch: true,
    vacations: [],
    calendar: false,
    reminder: 0,
    versions: {},
};

export type BodyInput = {
    kind: 'body';
    time: string;
    source: 'scale' | 'inbody';
    weight?: number;
    muscle?: number;
    fat?: number;
    fatRate?: number;
    bmi?: number;
    visceral?: number;
    abdomen?: number;
    water?: number;
    protein?: number;
    minerals?: number;
    metabolic?: number;
    waist?: number;
    score?: number;
    conditions?: string[];
    device?: string;
    note?: string;
};
export type HealthInput = { kind: 'water'; ml: number; time: string } | DailyInput | ExerciseInput | BodyInput;
export type HealthEntry = HealthInput & {
    id: string;
    date: string;
    photo?: boolean;
    createdAt?: number;
    updatedAt?: number;
    scheduleId?: string;
    calendarMark?: boolean;
};
const nonnegative = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
const positive = (n: unknown): n is number => nonnegative(n) && n > 0;
const strings = (a: unknown, fallback: string[] = []) =>
    Array.isArray(a) ? a.filter((v): v is string => typeof v === 'string' && !!v.trim()) : fallback;

function goals(data: Record<string, unknown>) {
    const result: Goals = { ...goalDefaults, disabled: strings(data.disabled) };
    for (const key of Object.keys(goalDefaults) as (keyof typeof goalDefaults)[]) {
        if (data[key] === undefined) continue;
        if (!positive(data[key])) return;
        result[key] = data[key];
    }
    if (result.minWeight <= result.maxWeight && result.sleepGoal <= 1440 && result.fatGoal <= 100) return result;
}
export function goalsAt(settings: HealthSettings, date: string): HealthSettings {
    const version = Object.keys(settings.versions || {})
        .filter((key) => key <= date)
        .sort()
        .at(-1);
    return version ? { ...settings, ...settings.versions[version] } : settings;
}
export function updateSettings(previous: HealthSettings, patch: Partial<HealthSettings>, date = seoulDate()) {
    const next = readHealthSettings({ ...previous, ...patch, versions: previous.versions });
    if (!next) return;
    const before = goals(previous);
    const after = goals(next);
    if (JSON.stringify(before) !== JSON.stringify(after)) {
        if (!Object.keys(next.versions).length) next.versions['0001-01-01'] = before!;
        next.versions[date] = after!;
    }
    return next;
}

export function readHealthSettings(data?: Record<string, unknown>): HealthSettings | undefined {
    if (!data) return;
    const { waterGoal, cupMl, coffeeMl, shots, mgPerShot, height = 179 } = data;
    const targets = goals(data);
    if (
        !targets ||
        !positive(waterGoal) ||
        !positive(cupMl) ||
        !positive(coffeeMl) ||
        !nonnegative(shots) ||
        !nonnegative(mgPerShot) ||
        !positive(height)
    )
        return;
    const versions: HealthSettings['versions'] = {};
    for (const [key, value] of Object.entries(data.versions ?? {})) {
        if (isScheduleDate(key) && value && typeof value === 'object') {
            const v = goals(value as Record<string, unknown>);
            if (v) versions[key] = v;
        }
    }
    const favorites = Array.isArray(data.favorites)
        ? data.favorites.flatMap((item) => {
              const value = item && typeof item === 'object' && readDaily(item);
              return value && (value.kind === 'meal' || value.kind === 'coffee') ? [value] : [];
          })
        : [];
    const library = data.library && cleanLibrary(data.library);
    const bodyPins = [...new Set(strings(data.bodyPins))]
        .filter((key): key is (typeof bodyKeys)[number] => bodyKeys.some(k => k === key))
        .slice(0, 5);
    return {
        ...targets,
        cupMl,
        coffeeMl,
        shots,
        mgPerShot,
        height,
        favorites,
        ...(bodyPins.length ? { bodyPins } : {}),
        versions,
        purposes: strings(data.purposes, purposes),
        painAreas: strings(data.painAreas, defaultHealthSettings.painAreas),
        hidden: strings(data.hidden),
        schoolLunch: data.schoolLunch !== false,
        vacations: Array.isArray(data.vacations) ? data.vacations.flatMap(v =>
            v && typeof v.start === 'string' && typeof v.end === 'string' && isScheduleDate(v.start) &&
            isScheduleDate(v.end) && v.start <= v.end ? [{ start: v.start, end: v.end }] : []
        ) : [],
        calendar: data.calendar === true,
        reminder: nonnegative(data.reminder) ? data.reminder : 0,
        ...(library ? { library } : {}),
    };
}

export const bodyKeys = [
    'weight',
    'muscle',
    'fat',
    'fatRate',
    'bmi',
    'visceral',
    'abdomen',
    'water',
    'protein',
    'minerals',
    'metabolic',
    'waist',
    'score',
] as const;
export function readHealthInput(data: Record<string, unknown>): HealthInput | undefined {
    const { kind, time, ml, source } = data;
    if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return;
    if (kind === 'water') return positive(ml) ? { kind, time, ml } : undefined;
    if (kind === 'exercise') return readExercise(data);
    if (kind === 'body') {
        if (source !== 'inbody' && source !== 'scale') return;
        const input: BodyInput = { kind, time, source };
        for (const key of bodyKeys) {
            if (data[key] == null || (source === 'scale' && !['weight', 'waist'].includes(key))) continue;
            if (
                !nonnegative(data[key]) ||
                (key === 'weight' && !data[key]) ||
                (['fatRate', 'score'].includes(key) && data[key] > 100)
            )
                return;
            input[key] = data[key];
        }
        if (!bodyKeys.some((key) => input[key] != null)) return;
        if (Array.isArray(data.conditions)) input.conditions = strings(data.conditions);
        if (typeof data.device === 'string') input.device = data.device.trim();
        if (typeof data.note === 'string') input.note = data.note.trim();
        return input;
    }
    return readDaily(data);
}

export function healthTotals(entries: HealthEntry[]) {
    const totals = { water: 0, coffee: 0, caffeine: 0, cups: 0, minutes: 0 };
    for (const entry of entries) {
        if (entry.kind === 'water') totals.water += entry.ml;
        if (entry.kind === 'coffee') {
            if (!entry.nonCoffee) {
                totals.coffee += entry.ml;
                totals.cups++;
            }
            totals.caffeine += entry.caffeine ?? 0;
        }
        if (entry.kind === 'exercise') totals.minutes += exerciseStats(entry).minutes;
    }
    return totals;
}

export function hippoMessage(percent: number) {
    if (percent === 0) return '하마랑 첫 잔을 마셔 볼까요?';
    if (percent <= 25) return '좋은 시작이에요!';
    if (percent <= 50) return '조금씩 잘 마시고 있어요.';
    if (percent <= 75) return '벌써 절반을 넘었어요!';
    if (percent < 100) return '오늘의 목표가 얼마 남지 않았어요.';
    return '오늘의 물 마시기 목표 달성!';
}
export const healthTags = ['헬스', '배구', '농구 지도', '병원', '회식', '건강검진', '휴식 예정'];
