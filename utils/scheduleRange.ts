import type { ScheduleEvent } from '../types';

type ScheduleDates = Pick<ScheduleEvent, 'date' | 'endDate'>;
type SchedulePeriod = Pick<ScheduleEvent, 'date' | 'endDate' | 'time' | 'endTime'>;
const DAY_MS = 86_400_000;

// Calendar dates are civil days. Always do arithmetic at UTC midnight, even across DST.
export function isScheduleDate(value: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const ms = Date.parse(value);
    return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}

export function shiftScheduleDate(date: string, days: number): string {
    if (!isScheduleDate(date)) return '';
    const shifted = new Date(Date.parse(date) + days * DAY_MS);
    return shifted.toISOString().slice(0, 10);
}

export function scheduleNights({ date, endDate }: ScheduleDates): number {
    return endDate && endDate > date && isScheduleDate(date) && isScheduleDate(endDate)
        ? (Date.parse(endDate) - Date.parse(date)) / DAY_MS
        : 0;
}

export function moveScheduleDates(period: ScheduleDates, date: string) {
    const nights = scheduleNights(period);
    return { date, endDate: nights ? shiftScheduleDate(date, nights) : '' };
}

export function scheduleRangeError({ date, endDate, time, endTime }: SchedulePeriod): string {
    if (!isScheduleDate(date)) return '시작일을 확인해 주세요.';
    if (endDate && !isScheduleDate(endDate)) return '종료일을 확인해 주세요.';
    if (endDate && endDate < date) return '종료일은 시작일보다 빠를 수 없습니다.';
    if ((!endDate || endDate === date) && endTime && (!time || endTime <= time)) {
        return '하루 일정의 종료 시간은 시작 시간보다 늦어야 합니다. 다음 날에 끝나면 종료일을 선택해 주세요.';
    }
    return '';
}

export function eventsOnDate(events: ScheduleEvent[], day: string): ScheduleEvent[] {
    return events
        .filter(event => event.date === day || (event.date < day && !!event.endDate && day <= event.endDate))
        .sort((a, b) => {
            if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
            // Keep ongoing events together above timed appointments on each day.
            const aRange = !!a.endDate && a.endDate > a.date;
            const bRange = !!b.endDate && b.endDate > b.date;
            if (aRange !== bRange) return aRange ? -1 : 1;
            return a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '');
        });
}

export function scheduleDayLabel(event: SchedulePeriod, day: string, showTime: boolean): string {
    const { date, endDate, time, endTime } = event;
    if (!endDate || endDate <= date) {
        if (!showTime || !time) return '';
        return endTime ? `${time}–${endTime}` : time;
    }
    if (day === date) return showTime && time ? `${time} 시작` : '시작';
    if (day === endDate) return showTime && endTime ? `${endTime} 종료` : '종료';
    return `${scheduleNights({ date, endDate: day }) + 1}일차`;
}

export function schedulePeriodLabel(event: SchedulePeriod, showTime = true): string {
    const { date, endDate, time, endTime } = event;
    if (!endDate || endDate <= date) return [date, scheduleDayLabel(event, date, showTime)].filter(Boolean).join(' ');
    return `${date}${showTime && time ? ' ' + time : ''} ~ ${endDate}${showTime && endTime ? ' ' + endTime : ''}`;
}
