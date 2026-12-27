export type HealthSettings = {
    waterGoal: number;
    cupMl: number;
    coffeeMl: number;
    shots: number;
    mgPerShot: number;
};

export const defaultHealthSettings: HealthSettings = {
    waterGoal: 1500, cupMl: 250, coffeeMl: 350, shots: 2, mgPerShot: 63,
};

export type HealthInput =
    | { kind: 'water'; ml: number; time: string }
    | { kind: 'coffee'; name: string; ml: number; shots: number; caffeine: number; time: string }
    | { kind: 'exercise'; name: string; minutes: number; note: string; time: string };

export type HealthEntry = HealthInput & { id: string; date: string };

const nonnegative = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
const positive = (n: unknown): n is number => nonnegative(n) && n > 0;

export function readHealthSettings(data?: Record<string, unknown>): HealthSettings | undefined {
    const { waterGoal, cupMl, coffeeMl, shots, mgPerShot } = data ?? {};
    if (positive(waterGoal) && positive(cupMl) && positive(coffeeMl) && nonnegative(shots) && nonnegative(mgPerShot)) {
        return { waterGoal, cupMl, coffeeMl, shots, mgPerShot };
    }
}

// 문서 경로에 있는 날짜와 ID를 제외하고, 종류별 입력 필드만 저장한다.
export function readHealthInput(data: Record<string, unknown>): HealthInput | undefined {
    const { kind, time, ml, shots, caffeine, minutes, note } = data;
    if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return;
    if (kind === 'water' && positive(ml)) return { kind, time, ml };
    const name = typeof data.name === 'string' && data.name.trim();
    if (!name) return;
    if (kind === 'coffee' && positive(ml) && nonnegative(shots) && nonnegative(caffeine)) {
        return { kind, time, name, ml, shots, caffeine };
    }
    if (kind === 'exercise' && nonnegative(minutes) && typeof note === 'string') {
        return { kind, time, name, minutes, note: note.trim() };
    }
}

export function healthTotals(entries: HealthEntry[]) {
    const totals = { water: 0, coffee: 0, caffeine: 0, cups: 0, minutes: 0 };
    for (const entry of entries) {
        if (entry.kind === 'water') totals.water += entry.ml;
        if (entry.kind === 'coffee') {
            totals.coffee += entry.ml;
            totals.caffeine += entry.caffeine;
            totals.cups++;
        }
        if (entry.kind === 'exercise') totals.minutes += entry.minutes;
    }
    return totals;
}
