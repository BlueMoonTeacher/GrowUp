import type { CSSProperties } from 'react';
import type { SubjectSetting } from '../types';

// Keep the stored timetable color classes compatible with existing subject settings.
export const ALL_DEFAULT_SUBJECTS: SubjectSetting[] = [
    { name: '국어', color: 'bg-red-100 text-red-800 border-red-200' },
    { name: '수학', color: 'bg-blue-100 text-blue-800 border-blue-200' },
    { name: '사회', color: 'bg-yellow-100 text-yellow-800 border-yellow-200' },
    { name: '과학', color: 'bg-green-100 text-green-800 border-green-200' },
    { name: '영어', color: 'bg-purple-100 text-purple-800 border-purple-200' },
    { name: '음악', color: 'bg-pink-100 text-pink-800 border-pink-200' },
    { name: '미술', color: 'bg-orange-100 text-orange-800 border-orange-200' },
    { name: '체육', color: 'bg-teal-100 text-teal-800 border-teal-200' },
    { name: '실과', color: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
    { name: '도덕', color: 'bg-gray-100 text-gray-800 border-gray-200' },
    { name: '창체', color: 'bg-lime-100 text-lime-800 border-lime-200' },
    { name: '안전', color: 'bg-amber-100 text-amber-800 border-amber-200' },
    // 1-2학년 과목 추가
    { name: '바생', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
    { name: '슬생', color: 'bg-cyan-100 text-cyan-800 border-cyan-200' },
    { name: '즐생', color: 'bg-rose-100 text-rose-800 border-rose-200' },
];

const SUBJECT_COLOR_HEX: Record<string, string> = {
    red: '#EF4444', orange: '#F97316', amber: '#F59E0B', yellow: '#EAB308', lime: '#84CC16',
    green: '#22C55E', emerald: '#10B981', teal: '#14B8A6', cyan: '#06B6D4', sky: '#0EA5E9',
    blue: '#3B82F6', indigo: '#6366F1', violet: '#8B5CF6', purple: '#A855F7', fuchsia: '#D946EF',
    pink: '#EC4899', rose: '#F43F5E', slate: '#64748B', gray: '#6B7280', white: '#FFFFFF',
};

const aliases: Record<string, string> = {
    '창의적체험활동': '창체', '안전한생활': '안전', '바른생활': '바생',
    '슬기로운생활': '슬생', '즐거운생활': '즐생',
};

const subjectKey = (name: string) => {
    const key = name.replace(/\s+/g, '');
    return Object.prototype.hasOwnProperty.call(aliases, key) ? aliases[key] : key;
};

const fallbackColors = ['#B94A6B', '#208B85', '#5974C8', '#9060BA', '#B97822', '#377FA2'];

export function getSubjectHex(subject: SubjectSetting): string {
    const { name, color, customColor } = subject;
    if (customColor && /^#[0-9a-f]{6}$/i.test(customColor)) return customColor;
    const key = subjectKey(name);
    const preset = ALL_DEFAULT_SUBJECTS.find(item => item.name === key);
    const tone = (color || preset?.color)?.match(/bg-([a-z]+)(?:-|$)/)?.[1];
    if (tone && tone !== 'white' && SUBJECT_COLOR_HEX[tone]) return SUBJECT_COLOR_HEX[tone];
    // An extra subject can be saved without an assigned color.
    const hash = Array.from(key).reduce((h, letter) => (h * 31 + letter.charCodeAt(0)) >>> 0, 0);
    return fallbackColors[hash % fallbackColors.length];
}

export function subjectStyle(name: string, settings: SubjectSetting[] = []): CSSProperties | undefined {
    if (!name) return undefined;
    const key = subjectKey(name);
    const subject = settings.find(s => s.name === name) || settings.find(s => subjectKey(s.name) === key);
    const hex = getSubjectHex(subject || { name, color: '' });
    const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    // Mix with white for the field and with a dark ink for readable type, even for pale custom colors.
    const mix = (weight: number, base: number) =>
        'rgb(' + rgb.map(v => Math.round(v * weight + base * (1 - weight))).join(',') + ')';
    return {
        '--subject-color': hex,
        '--subject-ink': mix(.42, 12),
        '--subject-fill': mix(.15, 255),
        '--subject-line': mix(.4, 234),
    } as CSSProperties;
}
