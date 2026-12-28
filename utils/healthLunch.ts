import { getHolidayPreset } from '@hyunbinseo/holidays-kr';
import { isScheduleDate } from './scheduleRange.ts';
import type { HealthSettings } from './healthLog';
import type { MealInput } from './healthDaily';

type Calendar = Pick<HealthSettings, 'schoolLunch' | 'vacations'>;

export async function offersSchoolLunch(date: string, settings: Calendar) {
    if (!settings.schoolLunch || !isScheduleDate(date)) return false;
    const weekday = new Date(date).getUTCDay();
    if (weekday === 0 || weekday === 6 || settings.vacations.some(v => v.start <= date && date <= v.end)) return false;
    try {
        const holidays = await getHolidayPreset(date.slice(0, 4));
        return !holidays[date];
    } catch {
        // No published calendar or offline. An ordinary lunch can still be switched manually.
        return false;
    }
}

// Only apply defaults to blank drafts. User-specified names, portions and nutrition take priority.
export function lunchDraft(input: MealInput, enabled: boolean): MealInput {
    if (input.name && !(input.school && input.name === '학교 급식')) return input;
    if (input.amount || input.quantity != null || (input.ratio != null && input.ratio !== 100) ||
        [input.protein, input.kcal, input.carbs, input.fat, input.ml].some(n => n != null)) return input;
    if (enabled && input.meal === '점심') return { ...input, name: '학교 급식', school: true, ratio: 100 };
    return input.school ? { ...input, name: '', school: false, ratio: undefined } : input;
}
