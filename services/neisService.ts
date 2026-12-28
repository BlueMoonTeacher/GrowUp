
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
}

const BASE_URL = 'https://open.neis.go.kr/hub';
const API_KEY = '6eabe979cc9640708ac6e96b3be5ccf8';

async function fetchNeisApi<T>(endpoint: string, params: Record<string, string>): Promise<T | null> {
    const url = new URL(`${BASE_URL}/${endpoint}`);
    url.search = new URLSearchParams({
        Type: 'json',
        pIndex: '1',
        pSize: '100', // Increased size to get more results for school search
        KEY: API_KEY,
        ...params
    }).toString();

    try {
        const response = await fetch(url.toString());
        if (!response.ok) {
            console.error(`NEIS API error for ${endpoint}: ${response.statusText}`);
            return null;
        }
        const data = await response.json();
        // No-service days (including vacations) return a top-level RESULT without a table.
        const table = data?.[endpoint];
        const result = data?.RESULT ?? table?.[0]?.head?.[1]?.RESULT;
        if (result?.CODE === 'INFO-200') return null;
        if (result?.CODE === 'INFO-000' && Array.isArray(table?.[1]?.row)) return table[1].row as T;
        console.warn('NEIS API', endpoint, result?.CODE ?? 'unexpected response');
        return null;
    } catch (error) {
        console.error('Error fetching from NEIS API:', error);
        return null;
    }
}


export const searchSchool = async (atptCode: string, schoolName: string): Promise<School[] | null> => {
    if (!atptCode || !schoolName) return null;
    return fetchNeisApi<School[]>('schoolInfo', {
        ATPT_OFCDC_SC_CODE: atptCode,
        SCHUL_NM: schoolName
    });
};

export const getMealInfo = async (atptCode: string, schoolCode: string, date: string): Promise<MealInfo[] | null> => {
    if (!atptCode || !schoolCode) return null;
    return fetchNeisApi<MealInfo[]>('mealServiceDietInfo', {
        ATPT_OFCDC_SC_CODE: atptCode,
        SD_SCHUL_CODE: schoolCode,
        MLSV_YMD: date.replace(/-/g, '')
    });
};
