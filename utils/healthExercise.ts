export const activities = ['헬스', '배구', '농구 지도', '걷기', '러닝', '홈트레이닝', '무릎 재활운동', '스트레칭', '기타 운동', '휴식'];
export const positions = ['레프트', '중앙', '세터', '기타'];
export const volleyballSkills = ['언더 리시브', '오버 리시브', '토스 정확도', '공격 타이밍', '스파이크 임팩트', '블로킹', '점프 컨디션', '경기 후반 체력', '전체 만족도'];
export const coachingLevels = ['설명 및 관찰 위주', '가벼운 슈팅 및 시범', '학생들과 직접 운동', '적극적인 경기 참여'];
export const rirOptions = ['5회 이상 가능', '3~4회 가능', '2회 가능', '1회 가능', '추가 수행 불가능'];
export const conditions = ['매우 피곤함', '피곤함', '보통', '좋음', '매우 좋음'];
export const intensities = ['가벼움', '보통', '힘듦', '매우 힘듦'];
export const regions = ['등', '가슴', '어깨', '팔', '하체 및 재활', '복근 및 코어', '유산소', '기타'];
export const modes = {
    weight: '사용 중량', oneHand: '덤벨 한 손', bothHands: '덤벨 양손 합계', assist: '보조 중량',
    reps: '맨몸 횟수', hold: '유지 시간', sides: '좌우 횟수', cardio: '유산소 구간',
};
export type Mode = keyof typeof modes;
export type MoveSpec = { name: string; region: string; mode: Mode };
export type ExerciseSet = {
    done: boolean; kg?: number; reps?: number; left?: number; right?: number; seconds?: number;
    rir?: string; note?: string; duration?: number; speed?: number; incline?: number;
    distance?: number; heartRate?: number; effort?: string;
};
export type Movement = MoveSpec & { sets: ExerciseSet[] };
export type Routine = { name: string; items: MoveSpec[] };
export type ExerciseLibrary = { moves: MoveSpec[]; favorites: string[]; routines: Routine[] };
export type ExerciseInput = {
    kind: 'exercise'; name: string; minutes: number; note: string; time: string;
    endTime?: string; intensity?: string; before?: string; after?: string; beforePain?: number; afterPain?: number;
    moves?: Movement[]; coaching?: string; positions?: string[]; games?: number; scores?: Record<string, number>;
    jumps?: number; spikes?: number; shoulder?: number; knee?: number; strengths?: string; next?: string;
    otherName?: string;
};

function group(region: string, mode: Mode, ...names: string[]): MoveSpec[] {
    return names.map(name => ({ name, region, mode }));
}

const defaultMoves = [
    ...group('등', 'weight', '랫풀다운'), ...group('등', 'assist', '어시스트 친업'), ...group('등', 'weight', '시티드 로우'),
    ...group('가슴', 'weight', '체스트 프레스', '펙덱 플라이'),
    ...group('어깨', 'weight', '숄더 프레스'), ...group('어깨', 'oneHand', '시티드 사이드 레터럴 레이즈'),
    ...group('어깨', 'weight', '케이블 페이스풀', '리버스 펙덱'),
    ...group('팔', 'weight', '원암 케이블 푸쉬다운', 'EZ바 이두컬'), ...group('팔', 'oneHand', '시티드 덤벨컬'),
    ...group('하체 및 재활', 'reps', '스쿼트', '미니 스쿼트'), ...group('하체 및 재활', 'weight', '레그프레스', '레그컬'),
    ...group('하체 및 재활', 'reps', '카프레이즈', '힙브릿지', '쿼드셋', '스트레이트 레그 레이즈'),
    ...group('복근 및 코어', 'reps', '크런치'), ...group('복근 및 코어', 'sides', '데드버그'),
    ...group('복근 및 코어', 'hold', '플랭크', '사이드 플랭크'),
    ...group('유산소', 'cardio', '트레드밀 걷기', '트레드밀 러닝', '인터벌 러닝', '실내 자전거'),
];
function routine(name: string, ...items: string[]): Routine {
    return { name, items: items.map(item => defaultMoves.find(move => move.name === item)!) };
}
export const defaultLibrary: ExerciseLibrary = {
    moves: defaultMoves, favorites: [],
    routines: [
        routine('등 + 어깨 + 이두', '랫풀다운', '어시스트 친업', '시티드 사이드 레터럴 레이즈', '케이블 페이스풀', '시티드 덤벨컬'),
        routine('가슴 + 삼두', '체스트 프레스', '펙덱 플라이', '원암 케이블 푸쉬다운'),
        routine('코어', '크런치', '데드버그', '플랭크'),
        routine('하체 및 무릎 관리', '쿼드셋', '스트레이트 레그 레이즈', '힙브릿지', '미니 스쿼트'),
    ],
};

const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const validName = (v: unknown): v is string => typeof v === 'string' && !!v.trim() && v.length <= 60;
const timeString = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const number = (v: unknown, min = 0, max = Infinity): v is number =>
    typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const integer = (v: unknown, min = 0, max = Infinity): v is number => number(v, min, max) && Number.isInteger(v);

function readSpec(raw: unknown): MoveSpec | undefined {
    if (!object(raw) || !validName(raw.name) || typeof raw.region !== 'string' || !regions.includes(raw.region) ||
        typeof raw.mode !== 'string' || !Object.hasOwn(modes, raw.mode)) return;
    return { name: raw.name.trim(), region: raw.region, mode: raw.mode as Mode };
}
function readList<T>(raw: unknown, read: (item: unknown) => T | undefined): T[] | undefined {
    if (!Array.isArray(raw)) return;
    const result: T[] = [];
    for (const item of raw) {
        const value = read(item);
        if (value === undefined) return;
        result.push(value);
    }
    return result;
}
export function cleanLibrary(raw: unknown): ExerciseLibrary | undefined {
    if (!object(raw)) return;
    const moves = readList(raw.moves, readSpec);
    const routines = readList(raw.routines, item => {
        if (!object(item) || !validName(item.name)) return;
        const items = readList(item.items, readSpec);
        if (items?.length) return { name: item.name.trim(), items };
    });
    if (!moves || !routines || !Array.isArray(raw.favorites)) return;
    const available = new Set(moves.map(m => m.name));
    if (available.size !== moves.length || new Set(routines.map(r => r.name)).size !== routines.length) return;
    const favorites = [...new Set(raw.favorites.filter(name => available.has(name)))];
    return { moves, routines, favorites };
}

// Only retain the fields of the chosen measurement mode, never arbitrary nested metadata.
function readSet(raw: unknown, mode: Mode): ExerciseSet | undefined {
    if (!object(raw) || typeof raw.done !== 'boolean') return;
    const set: ExerciseSet = { done: raw.done };
    if (raw.note !== undefined) {
        if (typeof raw.note !== 'string' || raw.note.length > 1200) return;
        if (raw.note.trim()) set.note = raw.note.trim();
    }
    if (mode === 'cardio') {
        for (const key of ['duration', 'speed', 'incline', 'distance', 'heartRate'] as const) {
            const n = raw[key];
            if (n === undefined) continue;
            if (!number(n, key === 'incline' ? -100 : 0, key === 'duration' ? 1440 : Infinity)) return;
            set[key] = n;
        }
        if (raw.effort !== undefined) {
            if (typeof raw.effort !== 'string' || !intensities.includes(raw.effort)) return;
            set.effort = raw.effort;
        }
    } else {
        if (raw.rir !== undefined) {
            if (typeof raw.rir !== 'string' || !rirOptions.includes(raw.rir)) return;
            set.rir = raw.rir;
        }
        const keys = mode === 'sides' ? ['left', 'right'] as const :
            mode === 'hold' ? ['seconds'] as const : ['reps'] as const;
        for (const key of keys) {
            const n = raw[key];
            if (n === undefined) continue;
            if (!integer(n)) return;
            set[key] = n;
        }
        if (['weight', 'oneHand', 'bothHands', 'assist'].includes(mode) && raw.kg !== undefined) {
            if (!number(raw.kg)) return;
            set.kg = raw.kg;
        }
    }
    return set;
}

export function elapsedMinutes(start: string, end: string) {
    const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
    return (minutes(end) - minutes(start) + 1440) % 1440;
}

export function readExercise(data: Record<string, unknown>): ExerciseInput | undefined {
    const { kind, time, minutes, name, note } = data;
    if (kind !== 'exercise' || !timeString(time) || !validName(name) || !number(minutes) || typeof note !== 'string') return;
    const entry: ExerciseInput = { kind, time, minutes, name: name.trim(), note: note.trim() };
    if (entry.name === '휴식') return entry;
    if (data.endTime) {
        if (!timeString(data.endTime)) return;
        entry.endTime = data.endTime;
        entry.minutes = elapsedMinutes(time, data.endTime);
    }
    for (const key of ['beforePain', 'afterPain'] as const) {
        const n = data[key];
        if (n === undefined) continue;
        if (!integer(n, 0, 10)) return;
        entry[key] = n;
    }
    for (const key of ['before', 'after', 'intensity'] as const) {
        const value = data[key];
        if (!value) continue;
        if (typeof value !== 'string' || !(key === 'intensity' ? intensities : conditions).includes(value)) return;
        entry[key] = value;
    }
    if (entry.name === '기타 운동' && data.otherName) {
        if (!validName(data.otherName)) return;
        entry.otherName = data.otherName.trim();
    }
    if (entry.name === '배구') {
        if (data.positions !== undefined) {
            if (!Array.isArray(data.positions) || !data.positions.every(p => positions.includes(p))) return;
            entry.positions = [...new Set(data.positions)];
        }
        if (data.scores !== undefined) {
            if (!object(data.scores)) return;
            entry.scores = {};
            for (const skill of volleyballSkills) {
                const n = data.scores[skill];
                if (n === undefined) continue;
                if (!integer(n, 1, 5)) return;
                entry.scores[skill] = n;
            }
        }
        for (const key of ['games', 'jumps', 'spikes', 'shoulder', 'knee'] as const) {
            const value = data[key];
            if (value === undefined) continue;
            if (!integer(value, 0, key === 'shoulder' || key === 'knee' ? 10 : Infinity)) return;
            entry[key] = value;
        }
        for (const key of ['strengths', 'next'] as const) {
            const value = data[key];
            if (!value) continue;
            if (typeof value !== 'string' || value.length > 1200) return;
            entry[key] = value.trim();
        }
    } else if (entry.name === '농구 지도') {
        if (data.coaching !== undefined) {
            if (typeof data.coaching !== 'string' || !coachingLevels.includes(data.coaching)) return;
            entry.coaching = data.coaching;
        }
    } else if (data.moves !== undefined) {
        const moves = readList(data.moves, raw => {
            const spec = readSpec(raw);
            if (!spec || !object(raw)) return;
            const sets = readList(raw.sets, s => readSet(s, spec.mode));
            if (sets) return { ...spec, sets };
        });
        if (!moves) return;
        entry.moves = moves;
    }
    return entry;
}

export const exerciseHasWork = (entry: ExerciseInput) =>
    !entry.moves?.length || entry.moves.some(move => move.sets.some(set => set.done));

export function cardioTotals(sets: ExerciseSet[]) {
    let duration = 0;
    let calculated: number | undefined;
    let device: number | undefined;
    for (const set of sets) {
        if (!set.done) continue;
        duration += set.duration ?? 0;
        if (set.speed !== undefined && set.duration !== undefined)
            calculated = (calculated ?? 0) + set.speed * set.duration / 60;
        if (set.distance !== undefined) device = (device ?? 0) + set.distance;
    }
    return { duration, calculated, device };
}

export function exerciseStats(entry: ExerciseInput) {
    const rest = entry.name === '휴식';
    const active = !rest && exerciseHasWork(entry);
    let sets = 0;
    const regions: Record<string, number> = {};
    const intervals: ExerciseSet[] = [];
    for (const move of active ? entry.moves ?? [] : []) {
        if (move.mode === 'cardio') intervals.push(...move.sets);
        else {
            const completed = move.sets.filter(s => s.done).length;
            sets += completed;
            if (completed) regions[move.region] = (regions[move.region] ?? 0) + completed;
        }
    }
    const duration = cardioTotals(intervals).duration;
    const minutes = active ? (entry.endTime ? elapsedMinutes(entry.time, entry.endTime) : entry.minutes) || duration : 0;
    const cardio = ['걷기', '러닝', '트레드밀', '자전거'].includes(entry.name) ? minutes : duration;
    return {
        gym: active && ['헬스', '근력 운동'].includes(entry.name), volleyball: active && entry.name === '배구',
        basketball: active && entry.name === '농구 지도', rest, minutes, cardio, sets, regions,
        scores: entry.scores ?? {}, beforePain: entry.beforePain, afterPain: entry.afterPain,
    };
}

const part = (n: number | undefined, unit: string, prefix = '') => n === undefined ? '' : prefix + n + unit;
const join = (...values: (string | undefined | false)[]) => values.filter(Boolean).join(' · ');
const km = (n: number) => +n.toFixed(3) + 'km';
export function cardioSummary(sets: ExerciseSet[]) {
    const { duration, calculated, device } = cardioTotals(sets);
    const partialCalculation = sets.some(s => s.done && (s.duration === undefined || s.speed === undefined));
    const partialDevice = sets.some(s => s.done && s.distance === undefined);
    return join(duration ? +duration.toFixed(2) + '분' : '',
        calculated !== undefined && (partialCalculation ? '계산 가능 구간 ' : '계산 ') + km(calculated),
        device !== undefined && (partialDevice ? '기기 입력 구간 ' : '기기 ') + km(device));
}
export function combinedCardio(moves: Movement[]) {
    const cardio = moves.filter(move => move.mode === 'cardio' && move.sets.some(set => set.done));
    if (cardio.length > 1) return cardioSummary(cardio.flatMap(move => move.sets));
}
export function setSummary(mode: Mode, set: ExerciseSet) {
    let load = '';
    if (mode === 'cardio') load = join(part(set.speed, 'km/h'), part(set.incline, '%', '경사 '), part(set.duration, '분'),
        part(set.distance, 'km', '기기 '), part(set.heartRate, 'bpm', '평균 '), set.effort);
    else if (mode === 'hold') load = part(set.seconds, '초');
    else if (mode === 'sides') load = set.left === set.right ? part(set.left, '회', '좌우 각각 ') :
        join(part(set.left, '회', '왼쪽 '), part(set.right, '회', '오른쪽 '));
    else {
        const prefix = mode === 'oneHand' ? '한 손 ' : mode === 'bothHands' ? '양손 합계 ' : '';
        const kg = part(set.kg, mode === 'assist' ? 'kg 보조' : 'kg', prefix);
        load = [kg, part(set.reps, '회')].filter(Boolean).join(' × ');
    }
    return join(load || '완료', set.rir && 'RIR ' + set.rir, set.note);
}

export function exerciseSummary(entry: ExerciseInput, includePain = true, includeNotes = true): string {
    if (!exerciseHasWork(entry)) return entry.name + ' · 완료한 세트 없음';
    const { minutes, volleyball, basketball } = exerciseStats(entry);
    const rows = [
        join(entry.otherName || entry.name, minutes ? +minutes.toFixed(2) + '분' : '', entry.intensity, basketball && entry.coaching),
        join(entry.before && '운동 전 ' + entry.before, entry.after && '운동 후 ' + entry.after),
        includePain && join(part(entry.beforePain, '/10', '운동 전 왼쪽 무릎 '), part(entry.afterPain, '/10', '운동 후 왼쪽 무릎 ')),
    ];
    for (const move of entry.moves ?? []) {
        const completed = move.sets.filter(set => set.done);
        if (!completed.length) continue;
        const total = move.mode === 'cardio' ? cardioSummary(completed) : completed.length + '세트';
        rows.push(join(move.name, total), ...completed.map(set => setSummary(move.mode, includeNotes ? set : { ...set, note: '' })));
    }
    const total = combinedCardio(entry.moves ?? []);
    if (total) rows.push('유산소 합계 ' + total);
    if (volleyball) {
        rows.push(join(part(entry.games, '세트'), entry.positions?.join(' / '), part(entry.jumps, '회', '점프 '), part(entry.spikes, '회', '스파이크 ')),
            join(...volleyballSkills.map(skill => part(entry.scores?.[skill], '/5', skill + ' '))),
            includePain && join(part(entry.shoulder, '/10', '어깨 불편감 '), part(entry.knee, '/10', '무릎 불편감 ')),
            includeNotes && entry.strengths && '잘된 점 ' + entry.strengths, includeNotes && entry.next && '보완할 점 ' + entry.next);
    }
    return [...rows, includeNotes && entry.note].filter(Boolean).join('\n');
}

// Only measurements carry over. RIR, heart rate and notes describe the original session.
export function plannedSet(set: ExerciseSet): ExerciseSet {
    const { rir, note, heartRate, effort, distance, ...load } = set;
    return { ...load, done: false };
}
export function plannedMovement(move: Movement): Movement {
    return { ...move, sets: move.sets.filter(set => set.done).map(plannedSet) };
}
