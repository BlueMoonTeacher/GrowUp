
import { isScheduleDate } from '../utils/scheduleRange.ts';

export interface School {
    ATPT_OFCDC_SC_CODE: string; // 시도교육청코드
    SD_SCHUL_CODE: string;      // 표준학교코드
    SCHUL_NM: string;           // 학교명
    LCTN_SC_NM: string;         // 소재지명
}

export interface MealInfo {
    DDISH_NM: string; // 메뉴
    CAL_INFO: string; // 칼로리
    NTR_INFO: string; // 영양정보
    MMEAL_SC_CODE?: string;
    MMEAL_SC_NM?: string;
    MLSV_YMD?: string;
}

const BASE_URL = 'https://open.neis.go.kr/hub';
const API_KEY = '6eabe979cc9640708ac6e96b3be5ccf8';

async function fetchNeisApi<T>(endpoint: string, params: Record<string, string>, signal?: AbortSignal): Promise<T | null> {
    const url = new URL(`${BASE_URL}/${endpoint}`);
    url.search = new URLSearchParams({
        Type: 'json',
        pIndex: '1',
        pSize: '100', // Increased size to get more results for school search
        KEY: API_KEY,
        ...params
    }).toString();

    // 원본 요청 오류에는 키가 포함된 URL이 들어올 수 있어 화면이나 콘솔에 전달하지 않는다.
    let data;
    try {
        const response = await fetch(url.toString(), {signal});
        if (!response.ok) throw new Error();
        data = await response.json();
    } catch {
        if (signal?.aborted) throw new Error('급식 조회 시간이 초과됐어요. 다시 시도해 주세요.');
        throw new Error('나이스에 연결하지 못했어요. 다시 시도해 주세요.');
    }
    const table = data?.[endpoint];
    const result = data?.RESULT ?? table?.[0]?.head?.[1]?.RESULT;
    if (result?.CODE === 'INFO-200') return null;
    if (result?.CODE === 'INFO-000' && Array.isArray(table?.[1]?.row)) return table[1].row as T;
    throw new Error('나이스에서 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
}


export const searchSchool = async (atptCode: string, schoolName: string): Promise<School[] | null> => {
    if (!atptCode || !schoolName) return null;
    return fetchNeisApi<School[]>('schoolInfo', {
        ATPT_OFCDC_SC_CODE: atptCode,
        SCHUL_NM: schoolName
    }).catch(() => null);
};

export const getMealInfo = async (atptCode: string, schoolCode: string, date: string): Promise<MealInfo[] | null> => {
    if (!atptCode || !schoolCode) return null;
    return fetchNeisApi<MealInfo[]>('mealServiceDietInfo', {
        ATPT_OFCDC_SC_CODE: atptCode,
        SD_SCHUL_CODE: schoolCode,
        MLSV_YMD: date.replace(/-/g, '')
    }).catch(() => null);
};

const lunchCache = new Map<string, { expires: number; rows: MealInfo[] }>();
const lunchRequests = new Map<string, Promise<MealInfo[]>>();
const lunchTtl = 10 * 60 * 1000;
const lunchLimit = 64;

async function requestLunch(atptCode: string, schoolCode: string, day: string): Promise<MealInfo[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
        const rows = await fetchNeisApi<MealInfo[]>('mealServiceDietInfo', {
            ATPT_OFCDC_SC_CODE: atptCode,
            SD_SCHUL_CODE: schoolCode,
            MLSV_YMD: day,
            MMEAL_SC_CODE: '2',
        }, controller.signal);
        if (rows?.some(row => !row || typeof row !== 'object' || Array.isArray(row))) {
            throw new Error('급식 정보를 읽지 못했어요. 다시 시도해 주세요.');
        }
        return (rows ?? []).filter(row =>
            (row.MMEAL_SC_CODE == null || String(row.MMEAL_SC_CODE).trim() === '2') &&
            (!row.MMEAL_SC_NM || ['중식', '점심'].includes(String(row.MMEAL_SC_NM).trim())) &&
            (row.MLSV_YMD == null || String(row.MLSV_YMD).trim().replaceAll('-', '') === day));
    } finally {
        clearTimeout(timer);
    }
}

export async function getSchoolLunch(atptCode: string, schoolCode: string, date: string): Promise<MealInfo[]> {
    const isoDate = date.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
    if (![atptCode, schoolCode].every(code => !!code && /^[A-Za-z0-9_-]+$/.test(code)) || !isScheduleDate(isoDate)) {
        throw new Error('학교와 급식 날짜를 확인해 주세요.');
    }
    const day = isoDate.replace(/-/g, '');
    const key = JSON.stringify([atptCode, schoolCode, day]);
    const cached = lunchCache.get(key);
    if (cached && cached.expires > Date.now()) return cached.rows.map(row => ({...row}));

    let request = lunchRequests.get(key);
    if (!request) {
        lunchCache.delete(key);
        request = requestLunch(atptCode, schoolCode, day).then(rows => {
            if (lunchCache.size >= lunchLimit) lunchCache.delete(lunchCache.keys().next().value);
            lunchCache.set(key, {expires: Date.now() + lunchTtl, rows});
            return rows;
        }).finally(() => lunchRequests.delete(key));
        lunchRequests.set(key, request);
    }
    return (await request).map(row => ({...row}));
}
