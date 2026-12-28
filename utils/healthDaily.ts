import type { HealthEntry } from './healthLog';

export type CoffeeInput = {
    kind: 'coffee'; time: string; name: string; ml: number; shots: number; caffeine?: number; nonCoffee?: boolean;
};
export type MealInput = {
    kind: 'meal'; time: string; name: string; meal: string; status: string; school?: boolean;
    amount?: string; quantity?: number; ratio?: number; protein?: number; kcal?: number;
    carbs?: number; fat?: number; ml?: number; note?: string;
};
export type SleepInput = {
    kind: 'sleep'; time: string; bed?: string; wake?: string; nap?: number; quality?: number;
    condition?: number; symptoms?: string[]; muscles?: string[]; note?: string;
};
export type PainInput = {
    kind: 'pain'; time: string; area: string; score: number; timing?: string;
    situations?: string[]; symptoms?: string[]; hospital?: boolean; treatment?: string;
    medication?: string; note?: string;
};
export type AlcoholInput = {
    kind: 'alcohol'; time: string; name: string; ml?: number; abv?: number; unit?: string;
    count?: number; unitMl?: number; beerMl?: number; beerAbv?: number; end?: string; note?: string;
};
export type DailyInput = CoffeeInput | MealInput | SleepInput | PainInput | AlcoholInput;

export const mealTypes = ['아침', '점심', '저녁', '간식', '야식'];
export const mealStates = ['식사 완료', '간단하게 먹음', '결식', '미기록'];
export const conditions = ['매우 피곤함', '피곤함', '보통', '좋음', '매우 좋음'];
export const sleepSigns = ['근육통', '피로감', '졸림', '속쓰림', '숙취', '스트레스', '소화 불편'];
export const muscleAreas = ['가슴', '등', '어깨', '이두', '삼두', '복부', '허벅지', '종아리', '기타'];
export const painAreas = ['왼쪽 무릎', '왼쪽 발바닥', '오른쪽 발바닥', '오른쪽 무릎', '왼쪽 어깨', '오른쪽 어깨', '허리', '기타 부위'];
export const painSigns = ['붓기', '심한 부종', '열감', '발열', '무릎 걸림·잠김', '무릎에 힘 빠짐', '체중 부하 어려움'];
export const painTimes = ['기상 직후', '운동 전', '운동 직후', '운동 다음 날 아침', '기타 시간'];
export const painSituations = [
    '가만히 있을 때', '아침에 일어났을 때', '평지 걷기', '오래 서 있기', '오래 앉아 있기',
    '무릎 굽히기', '계단 올라가기', '계단 내려가기', '스쿼트', '런지', '점프', '착지', '운전', '기타',
];

// 프리셋의 시각은 실제로 기록을 시작할 때 선택한 한국 시각으로 교체한다.
const coffee = (name: string, shots: number, ml: number, caffeine: number): CoffeeInput =>
    ({ kind: 'coffee', time: '00:00', name, shots, ml, caffeine });
export const coffeePresets: CoffeeInput[] = [
    coffee('브레빌 1샷', 1, 350, 63), coffee('브레빌 2샷', 2, 350, 126),
    coffee('카페 아메리카노', 2, 350, 126), coffee('카페라떼', 2, 350, 126),
    coffee('디카페인', 2, 350, 2), { ...coffee('기타 카페인 음료', 0, 250, 0), nonCoffee: true },
];
const food = (name: string, amounts: Partial<MealInput>): MealInput =>
    ({ kind: 'meal', time: '00:00', name, meal: '간식', status: '식사 완료', ...amounts });
export const foodPresets: MealInput[] = [
    food('테이크핏 맥스 고소한맛 1개', { protein: 24, ml: 250 }),
    food('삶은 달걀 1개', { protein: 6 }), food('삶은 달걀 2개', { protein: 12 }),
    food('닭가슴살 100g', { protein: 23 }), food('소고기 100g', { protein: 20 }),
    food('생선회 100g', { protein: 20 }), food('우유 200mL', { protein: 6, ml: 200 }),
    food('학교 급식', { school: true, meal: '점심', ratio: 100 }),
];
const glass = (name: string, ml: number, abv: number): AlcoholInput =>
    ({ kind: 'alcohol', time: '00:00', name, ml, abv, count: 1, unit: '잔', unitMl: ml });
export const alcoholPresets: AlcoholInput[] = [
    { kind: 'alcohol', time: '00:00', name: '금주' },
    glass('소주', 50, 16), glass('맥주', 500, 5),
    { kind: 'alcohol', time: '00:00', name: '소맥', ml: 50, abv: 16, beerMl: 150, beerAbv: 5 },
    glass('와인', 150, 13), glass('막걸리', 200, 6), glass('위스키', 30, 40),
    { kind: 'alcohol', time: '00:00', name: '기타' },
];

export function defaultDaily<K extends DailyInput['kind']>(kind: K, time: string): Extract<DailyInput, {kind: K}> {
    const hour = Number(time.slice(0, 2));
    const meal = hour < 10 ? '아침' : hour < 15 ? '점심' : hour < 17 ? '간식' : hour < 21 ? '저녁' : '야식';
    const drafts: { [T in DailyInput['kind']]: Extract<DailyInput, {kind: T}> } = {
        coffee: { ...coffeePresets[1], time },
        meal: { ...food('', { meal }), time },
        sleep: { kind: 'sleep', time },
        pain: { kind: 'pain', time, area: painAreas[0], score: NaN },
        alcohol: { ...alcoholPresets[1], time },
    };
    return drafts[kind];
}

const validTime = (value: unknown): value is string =>
    typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const text = (v: unknown) => typeof v === 'string' ? v.trim() : '';
const number = (v: unknown, max = 1_000_000): v is number =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
const score = (value: unknown, min: number, max: number) => number(value, max) && value >= min && Number.isInteger(value);
const choices = (v: unknown, options: string[]) =>
    Array.isArray(v) ? options.filter(option => v.includes(option)) : [];
const defined = <T extends object>(value: T): T =>
    Object.fromEntries(Object.entries(value).filter(([, v]) =>
        v !== undefined && v !== '' && !(Array.isArray(v) && !v.length))) as T;

// 이 경계에서 사진, ID, 다른 앱 영역의 필드를 제거한다. 빈 수치와 명시적인 0은 구분한다.
export function readDaily(data: Record<string, unknown>): DailyInput | undefined {
    const { kind, time, ml, shots, caffeine, quantity, ratio, protein, kcal, carbs, fat,
        bed, wake, nap, condition, quality, end, unit, count, unitMl, abv, beerMl, beerAbv } = data;
    if (!validTime(time)) return;
    const name = text(data.name);
    const note = text(data.note);
    if (kind === 'coffee' && name && number(ml, Infinity) && ml > 0 && number(shots, Infinity)) {
        if (data.nonCoffee === true && caffeine === undefined) return {kind,time,name,ml,shots,nonCoffee:true};
        if (number(caffeine, Infinity)) return { kind, time, name, ml, shots, caffeine, ...(data.nonCoffee === true ? { nonCoffee: true } : {}) };
    }
    if (kind === 'meal') {
        const meal = text(data.meal);
        const status = text(data.status);
        if (!mealTypes.includes(meal) || !mealStates.includes(status)) return;
        if (status === '결식' || status === '미기록') {
            return { kind, time, name: '', meal, status, ...(note ? { note } : {}) };
        }
        const foodName = name || (data.school !== true && number(protein) ? '단백질 직접 입력' : '');
        if (!foodName || (ratio !== undefined && !number(ratio, 100)) ||
            (quantity !== undefined && (!number(quantity) || !quantity)) ||
            [protein, kcal, carbs, fat, ml].some(n => n !== undefined && !number(n))) return;
        return defined({ kind, time, name: foodName, meal, status, school: data.school === true || undefined,
            amount: text(data.amount), quantity, ratio, protein, kcal, carbs, fat, ml, note }) as MealInput;
    }
    if (kind === 'sleep') {
        if ((bed !== undefined && !validTime(bed)) || (wake !== undefined && !validTime(wake)) ||
            (nap !== undefined && !number(nap, 1440)) ||
            [quality, condition].some(n => n !== undefined && !score(n, 1, 5))) return;
        const symptoms = choices(data.symptoms, sleepSigns);
        const muscles = symptoms.includes('근육통') ? choices(data.muscles, muscleAreas) : [];
        if (!bed && !wake && nap === undefined && !quality && !condition && !symptoms.length && !note) return;
        return defined({ kind, time, bed, wake, nap, quality, condition, symptoms, muscles, note }) as SleepInput;
    }
    if (kind === 'pain') {
        const area = text(data.area);
        const timing = text(data.timing);
        if (!area || !score(data.score, 0, 10) || (timing && !painTimes.includes(timing))) return;
        return defined({ kind, time, area, timing, score: data.score, situations: choices(data.situations, painSituations),
            symptoms: choices(data.symptoms, painSigns), hospital: data.hospital === true || undefined,
            treatment: text(data.treatment), medication: text(data.medication), note }) as PainInput;
    }
    if (kind === 'alcohol' && name) {
        if (name === '금주') return { kind, time, name, ...(note ? {note} : {}) };
        if ((end !== undefined && !validTime(end)) ||
            [ml, count, unitMl, beerMl].some(n => n !== undefined && (!number(n) || !n)) ||
            [abv, beerAbv].some(n => n !== undefined && !number(n, 100))) return;
        return defined({kind, time, name, ml, abv, end, note,
            ...(unit === '잔' || unit === '병' ? { unit, count, unitMl } : {}),
            ...(name === '소맥' ? { beerMl, beerAbv } : {}) }) as AlcoholInput;
    }
}

const round = (value: number) => Math.round(value * 1000) / 1000;
const display = (value: number) => value.toLocaleString('ko-KR', { maximumFractionDigits: 1 });

export function proteinProgress(total: number | undefined, goal: number) {
    if (total == null) return { percent: '—', caption: '음식이나 음료를 한 번만 기록하면 돼요.' };
    const percent = Math.round(total / goal * 100);
    if (total >= goal) return { percent: percent + '%', caption: '단백질 목표를 달성했어요.' };
    // 목표에 조금 못 미친 날이 반올림 때문에 100% 또는 0g 남음으로 보이지 않게 한다.
    const remaining = round(goal - total);
    const amount = remaining ? remaining.toLocaleString('ko-KR') + 'g' : '0.001g 미만';
    return { percent: Math.min(99, percent) + '%', caption: '목표까지 ' + amount + ' 남았어요.' };
}

// 음식과 단백질, 음료 카드는 별도 사본 없이 한 끼의 동일한 섭취량을 참조한다.
export function mealTotals(meal: MealInput): Pick<MealInput, 'protein'|'kcal'|'carbs'|'fat'|'ml'> {
    if (meal.status === '결식' || meal.status === '미기록') return {};
    const scale = (meal.quantity ?? 1) * (meal.ratio ?? 100) / 100;
    const portion = (n?: number) => n === undefined ? undefined : round(n * scale);
    return defined({ protein: portion(meal.protein), kcal: portion(meal.kcal), ml: portion(meal.ml),
        carbs: portion(meal.carbs), fat: portion(meal.fat) });
}

export function sleepMinutes({bed, wake}: SleepInput): number | undefined {
    if (!validTime(bed) || !validTime(wake)) return;
    const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
    return (toMinutes(wake) - toMinutes(bed) + 1440) % 1440;
}

export function alcoholGrams(entry: AlcoholInput): number | undefined {
    if (entry.name === '금주') return 0;
    const { ml, abv, beerMl, beerAbv } = entry;
    if (ml === undefined || abv === undefined) return;
    if (entry.name !== '소맥') return ml * abv / 100 * 0.789;
    if (beerMl === undefined || beerAbv === undefined) return;
    return (ml * abv + beerMl * beerAbv) / 100 * 0.789;
}

export type DailyStats = {
    protein?: number; kcal?: number; beverages?: number; coffee?: number; cups?: number;
    caffeine?: number; lastCaffeine?: string; sleep?: number; condition?: number; skipped: number;
    alcohol?: number; drank: boolean; sober: boolean; alcoholMl: Record<string, number>;
};

export function dailyStats(entries: HealthEntry[]): DailyStats {
    const result: DailyStats = { skipped: 0, drank: false, sober: false, alcoholMl: {} };
    const sum = (k: 'protein'|'kcal'|'beverages'|'coffee'|'cups'|'caffeine'|'alcohol', n?: number) => {
        if (n !== undefined) result[k] = round((result[k] ?? 0) + n);
    };
    const byDrink = new Map<string, number>();
    const drink = (name: string, ml?: number) => {
        if (ml !== undefined) byDrink.set(name, round((byDrink.get(name) ?? 0) + ml));
    };
    let lastSleep = '', lastCondition = '';
    const missed = new Set<string>();
    const eaten = new Set<string>();
    for (const item of entries) {
        if (item.kind === 'water') sum('beverages', item.ml);
        if (item.kind === 'coffee') {
            sum('beverages', item.ml);
            if (!item.nonCoffee) {
                sum('coffee', item.ml);
                sum('cups', 1);
            }
            sum('caffeine', item.caffeine);
            if (item.caffeine > 0 && item.time > (result.lastCaffeine ?? '')) result.lastCaffeine = item.time;
        }
        if (item.kind === 'meal') {
            if (item.status === '결식') missed.add(item.meal);
            else if (item.status !== '미기록') eaten.add(item.meal);
            const totals = mealTotals(item);
            sum('protein', totals.protein);
            sum('kcal', totals.kcal);
            sum('beverages', totals.ml);
        }
        if (item.kind === 'sleep') {
            const duration = sleepMinutes(item);
            if (duration !== undefined && item.time > lastSleep) {
                result.sleep = duration;
                lastSleep = item.time;
            }
            if (item.condition !== undefined && item.time > lastCondition) {
                result.condition = item.condition;
                lastCondition = item.time;
            }
        }
        if (item.kind === 'alcohol') {
            if (item.name === '금주') result.sober = true;
            else {
                result.drank = true;
                sum('alcohol', alcoholGrams(item));
                if (item.name === '소맥') {
                    drink('소주', item.ml);
                    drink('맥주', item.beerMl);
                } else drink(item.name, item.ml);
            }
        }
    }
    for (const meal of missed) if (!eaten.has(meal)) result.skipped++;
    if (result.drank) result.sober = false;
    if (result.sober) result.alcohol = 0;
    result.alcoholMl = Object.fromEntries(byDrink);
    return result;
}

export function mealSummary(meal: MealInput) {
    const { ml, protein, kcal, carbs, fat } = mealTotals(meal);
    return [
        protein !== undefined && '단백질 ' + display(protein) + 'g',
        ml !== undefined && '음료 ' + display(ml) + 'mL',
        kcal !== undefined && display(kcal) + 'kcal',
        carbs !== undefined && '탄수화물 ' + display(carbs) + 'g',
        fat !== undefined && '지방 ' + display(fat) + 'g',
    ].filter(Boolean).join(' · ');
}

export function dailySummary(entry: DailyInput, includeNotes = true): string {
    const join = (...values: (string | false | undefined)[]) => values.filter(Boolean).join(' · ');
    if (entry.kind === 'coffee') return join(entry.name, entry.shots > 0 && entry.shots + '샷',
        entry.ml + 'mL', entry.caffeine == null ? '카페인 미기록' : '카페인 약 ' + display(entry.caffeine) + 'mg');
    const note = includeNotes && entry.note;
    if (entry.kind === 'meal') {
        const nutrients = mealSummary(entry);
        return join(entry.meal, entry.status !== '식사 완료' && entry.status,
            !!entry.school && !entry.name.includes('급식') && '학교 급식', entry.name, entry.amount,
            entry.quantity !== undefined && entry.quantity !== 1 && entry.quantity + '인분',
            entry.ratio !== undefined && entry.ratio + '% 섭취', !!nutrients && '추정 ' + nutrients, note);
    }
    if (entry.kind === 'sleep') {
        const duration = sleepMinutes(entry);
        return join(entry.bed && '취침 ' + entry.bed, entry.wake && '기상 ' + entry.wake,
            duration !== undefined && '야간 수면 ' + Math.floor(duration / 60) + '시간 ' + duration % 60 + '분',
            entry.nap !== undefined && (entry.nap ? '낮잠 ' + entry.nap + '분' : '낮잠 없음'),
            entry.quality !== undefined && '수면 만족도 ' + entry.quality + '/5',
            entry.condition !== undefined && '컨디션 ' + conditions[entry.condition - 1] + ' ' + entry.condition + '/5',
            entry.symptoms?.join(', '), entry.muscles?.join(', '), note);
    }
    if (entry.kind === 'pain') return join(entry.area + ' ' + entry.score + '/10', entry.timing,
        entry.situations?.join(', '), entry.symptoms?.join(', '), includeNotes && entry.hospital && '병원 방문',
        includeNotes && entry.treatment && '치료 ' + entry.treatment,
        includeNotes && entry.medication && '복용 약물 ' + entry.medication, note);
    const estimated = alcoholGrams(entry);
    if (entry.name === '금주') return join(entry.name, note);
    return join(entry.name, entry.end && '종료 ' + entry.end,
        entry.unit && entry.count !== undefined && entry.count + entry.unit,
        entry.ml !== undefined && (entry.name === '소맥' ? '소주 ' : '') + display(entry.ml) + 'mL',
        entry.abv !== undefined && entry.abv + '%',
        entry.beerMl !== undefined && '맥주 ' + display(entry.beerMl) + 'mL',
        entry.beerAbv !== undefined && entry.beerAbv + '%',
        estimated !== undefined && '추정 순수 알코올 ' + display(estimated) + 'g', note);
}
