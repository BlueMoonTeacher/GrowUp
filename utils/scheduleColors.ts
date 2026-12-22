import type { CSSProperties } from 'react';
import type { ScheduleCategoryDef } from '../types';

// Keep the stored class names and color-picker values independent of the calendar tones.
export const COLOR_PALETTE = [
    { name: 'Blue', class: 'bg-blue-100 text-blue-800 border-blue-200', hex: '#3B82F6' },
    { name: 'Green', class: 'bg-green-100 text-green-800 border-green-200', hex: '#22C55E' },
    { name: 'Red', class: 'bg-red-100 text-red-800 border-red-200', hex: '#EF4444' },
    { name: 'Orange', class: 'bg-orange-100 text-orange-800 border-orange-200', hex: '#F97316' },
    { name: 'Yellow', class: 'bg-yellow-100 text-yellow-800 border-yellow-200', hex: '#EAB308' },
    { name: 'Purple', class: 'bg-purple-100 text-purple-800 border-purple-200', hex: '#A855F7' },
    { name: 'Pink', class: 'bg-pink-100 text-pink-800 border-pink-200', hex: '#EC4899' },
    { name: 'Indigo', class: 'bg-indigo-100 text-indigo-800 border-indigo-200', hex: '#6366F1' },
    { name: 'Teal', class: 'bg-teal-100 text-teal-800 border-teal-200', hex: '#14B8A6' },
    { name: 'Cyan', class: 'bg-cyan-100 text-cyan-800 border-cyan-200', hex: '#06B6D4' },
    { name: 'Lime', class: 'bg-lime-100 text-lime-800 border-lime-200', hex: '#84CC16' },
    { name: 'Slate', class: 'bg-slate-100 text-slate-800 border-slate-200', hex: '#64748B' },
];

export function getCategoryHex(category?: ScheduleCategoryDef) {
    if (category?.color && /^#[0-9a-f]{6}$/i.test(category.color)) return category.color;
    return COLOR_PALETTE.find(color => color.class === category?.colorClass)?.hex ?? '#64748B';
}

function categoryChannels(hex: string) {
    const rgb = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
    const low = Math.min(...rgb);
    const high = Math.max(...rgb);
    const middle = (low + high) / 2;
    // Blend the chosen color with its saturated hue. Limit amplification near gray.
    const span = Math.max(60, high - low);
    return rgb.map(value => (value / 255 + 0.5 + (value - middle) / span) / 2);
}

export function getScheduleCategoryStyle(category?: ScheduleCategoryDef): CSSProperties {
    const channels = categoryChannels(getCategoryHex(category));
    // Opaque, separate ranges keep labels readable over both current and adjacent months.
    const tone = (min: number, max: number) => '#' + channels.map(value =>
        Math.round(min + value * (max - min)).toString(16).padStart(2, '0')
    ).join('');
    return {
        backgroundColor: tone(157, 250),
        borderColor: tone(22, 135),
        color: tone(4, 70),
    };
}

export function nextScheduleColor(categories: ScheduleCategoryDef[]) {
    // Prefer the swatch furthest from its closest existing color, including custom shades.
    const used = categories.map(category => categoryChannels(getCategoryHex(category)));
    let choice = COLOR_PALETTE[categories.length % COLOR_PALETTE.length];
    let bestDistance = 0;
    for (const swatch of COLOR_PALETTE) {
        const candidate = categoryChannels(swatch.hex);
        const distance = Math.min(...used.map(other =>
            candidate.reduce((sum, value, i) => sum + (value - other[i]) ** 2, 0)
        ));
        if (distance > bestDistance) {
            bestDistance = distance;
            choice = swatch;
        }
    }
    return choice;
}
