import { getHolidayPreset } from '@hyunbinseo/holidays-kr';
import { isScheduleDate } from './scheduleRange.ts';
import type { HealthSettings } from './healthLog';
import { readDaily, type MealInput } from './healthDaily.ts';
import type { MealInfo } from '../services/neisService';

type Calendar = Pick<HealthSettings, 'schoolLunch' | 'vacations'>;

export type SchoolLunch = Pick<MealInput, 'name' | 'protein' | 'kcal' | 'carbs' | 'fat'>;

export function schoolLunchId(date: string): string {
    return 'school-lunch-' + date;
}

export function schoolLunchEntry(date: string, menu: SchoolLunch): MealInput {
    const { name, protein, kcal, carbs, fat } = menu;
    const meal = readDaily({
        kind: 'meal', time: '12:00', meal: '점심', status: '식사 완료', school: true, ratio: 100,
        name, protein, kcal, carbs, fat,
    });
    if (!isScheduleDate(date) || meal?.kind !== 'meal') throw new Error('급식 날짜와 메뉴를 확인해 주세요.');
    return meal;
}

const lines = (value: string) => typeof value === 'string'
    ? value.replace(/<br\s*\/?>/gi, '\n').replace(/&nbsp;|&#160;/gi, ' ').split(/[\r\n]+/)
    : [];

function menuName(raw: string) {
    const items = lines(raw).map(line => line
        .replace(/\[\s*(?:중식|점심)\s*\]/g, '')
        // 음식명 속 숫자와 원산지, 분량 등은 그대로 두고 알레르기 번호만 제거한다.
        .replace(/[(（]\s*(?:1[0-9]|[1-9])(?:\s*[.,]\s*(?:1[0-9]|[1-9]))*[.]?\s*[)）]/g, '')
        .replace(/(^|[^\d.])(?:1[0-9]|[1-9])(?:(?:[.,](?:1[0-9]|[1-9]))+\.?|\.)\s*$/, '$1')
        .replace(/\s+/g, ' ').trim()
    ).filter(item => item && item !== '중식' && item !== '점심');
    const full = items.join(', ');
    // 급식 메뉴 입력란의 maxLength는 300이다. 이모지의 UTF-16 문자쌍을 나누지 않는다.
    return full.length <= 300 ? full : full.slice(0, 299).replace(/[\uD800-\uDBFF]$|[,\s]+$/u, '') + '…';
}

function nutrientValue(raw: string, unit: 'g' | 'kcal') {
    const match = raw.normalize('NFKC').trim().toLowerCase()
        .match(/^(?:\(\s*(g|kcal)\s*\)\s*:\s*|:\s*)?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s*(g|kcal)?$/);
    if (!match || (match[1] ?? match[4]) !== unit || (match[4] && match[4] !== unit)) return;
    const value = Number(match[2].replaceAll(',', '') + (match[3] ?? ''));
    if (Number.isFinite(value) && value <= 1_000_000) return value;
}

// 조회 날짜와 중식임을 확인한 한 행에서만 메뉴와 영양값을 함께 읽는다.
export function parseSchoolLunch(rows: MealInfo[], date: string): SchoolLunch | undefined {
    if (!Array.isArray(rows) || !isScheduleDate(date)) return;
    const day = date.replaceAll('-', '');
    for (const row of rows) {
        if (!row || typeof row.DDISH_NM !== 'string') continue;
        const served = String(row.MLSV_YMD ?? '').trim();
        if (served && served !== day && served !== date) continue;
        const code = String(row.MMEAL_SC_CODE ?? '').trim();
        const meal = String(row.MMEAL_SC_NM ?? '').trim();
        if (code && code !== '2') continue;
        if (meal && meal !== '중식' && meal !== '점심') continue;
        if (/\[\s*(?:조식|석식|아침|저녁)\s*\]/.test(row.DDISH_NM)) continue;
        if (!code && !meal && !/\[\s*(?:중식|점심)\s*\]/.test(row.DDISH_NM)) continue;

        const name = menuName(row.DDISH_NM);
        if (!name) continue;
        const lunch: SchoolLunch = { name };
        const kcal = nutrientValue(typeof row.CAL_INFO === 'string' ? row.CAL_INFO : '', 'kcal');
        if (kcal != null) lunch.kcal = kcal;
        const fields = { 단백질: 'protein', 탄수화물: 'carbs', 지방: 'fat' } as const;
        for (const line of lines(row.NTR_INFO)) {
            const parts = line.trim().match(/^(단백질|탄수화물|지방)\s*(.*)$/);
            if (!parts) continue;
            const value = nutrientValue(parts[2], 'g');
            if (value != null) lunch[fields[parts[1] as keyof typeof fields]] = value;
        }
        return lunch;
    }
}

export async function offersSchoolLunch(date: string, settings: Calendar) {
    if (!settings.schoolLunch || !isScheduleDate(date)) return false;
    const weekday = new Date(date).getUTCDay();
    if (weekday === 0 || weekday === 6 || settings.vacations.some(v => v.start <= date && date <= v.end)) return false;
    try {
        const holidays = await getHolidayPreset(date.slice(0, 4));
        return !holidays[date];
    } catch {
        // Outside the calendar's published years the NEIS menu still confirms actual service.
        return true;
    }
}

export function isLunchPlaceholder(input: MealInput) {
    return !!input.school && input.name === '학교 급식' && !hasNutrition(input);
}

function hasNutrition(input: MealInput) {
    return !!input.amount || [input.protein, input.kcal, input.carbs, input.fat, input.ml].some(n => n != null);
}

// Keep the editable portion separate from the menu for the selected date.
export function lunchDraft(input: MealInput, menu?: SchoolLunch): MealInput {
    if (!menu || input.meal !== '점심' || input.status === '결식' || input.status === '미기록') return input;
    if (input.name ? !isLunchPlaceholder(input) : hasNutrition(input)) return input;
    return { ratio: 100, ...input, ...menu, school: true };
}
