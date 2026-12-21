import type { ScheduleCategoryDef } from '../types';

export function findScheduleCategory(categories: ScheduleCategoryDef[], value: string) {
    return categories.find(cat => cat.label === value) ?? categories.find(cat => cat.id === value);
}

export function scheduleBadge(category: ScheduleCategoryDef | undefined, text: string) {
    const badge = category?.badge?.trim();
    return badge && !text.trimStart().startsWith(badge) ? badge : '';
}

export function scheduleDisplayText(category: ScheduleCategoryDef | undefined, text: string) {
    const badge = scheduleBadge(category, text);
    return badge ? `${badge} ${text}` : text;
}
