import type { ScheduleCategoryDef } from '../types';

function swatch(name: string, hex: string, backgroundColor: string, borderColor: string, color: string) {
    const key = name.toLowerCase();
    return {
        name, hex, class: `bg-${key}-100 text-${key}-800 border-${key}-200`,
        style: { backgroundColor, borderColor, color },
    };
}

type CategoryStyle = ReturnType<typeof swatch>['style'];

// The first HEX and class identify saved settings. The other three colors are display only.
export const COLOR_PALETTE = [
    swatch('Blue', '#3B82F6', '#8ac4ff', '#235a99', '#092d65'),
    swatch('Green', '#22C55E', '#96e9b2', '#257341', '#0c4421'),
    swatch('Red', '#EF4444', '#ffa097', '#a52b27', '#621513'),
    swatch('Orange', '#F97316', '#ffc688', '#9a4c0a', '#603108'),
    swatch('Yellow', '#EAB308', '#ffe768', '#8e6900', '#503900'),
    swatch('Purple', '#A855F7', '#e1c5ff', '#8045a3', '#481567'),
    swatch('Pink', '#EC4899', '#ff9fd4', '#ad2868', '#65113c'),
    swatch('Indigo', '#6366F1', '#aea3f6', '#5241ad', '#271a67'),
    swatch('Teal', '#14B8A6', '#67cdb6', '#10695a', '#013d37'),
    swatch('Cyan', '#06B6D4', '#a0f0fb', '#007490', '#01475a'),
    swatch('Lime', '#84CC16', '#bfe867', '#55770d', '#304600'),
    swatch('Slate', '#64748B', '#d3d4da', '#606776', '#2f3947'),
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

export function getScheduleCategoryStyle(category?: ScheduleCategoryDef): CategoryStyle {
    const hex = getCategoryHex(category).toUpperCase();
    const preset = COLOR_PALETTE.find(item => item.hex === hex);
    if (preset) return preset.style;

    const channels = categoryChannels(hex);
    const tint = (min: number, max: number) => '#' + channels.map(value =>
        Math.round(min + value * (max - min)).toString(16).padStart(2, '0')
    ).join('');
    return {
        backgroundColor: tint(157, 250),
        borderColor: tint(22, 135),
        color: tint(4, 70),
    };
}

function mix(hex: string, target: number, amount: number) {
    return '#' + [1, 3, 5].map(index => {
        const value = parseInt(hex.slice(index, index + 2), 16);
        return Math.round(value + (target - value) * amount).toString(16).padStart(2, '0');
    }).join('');
}

function shades(style: CategoryStyle) {
    return [
        { ...style, backgroundColor: mix(style.backgroundColor, 255, .62) },
        {
            backgroundColor: mix(style.backgroundColor, 0, .24),
            borderColor: mix(style.borderColor, 0, .45),
            color: mix(style.color, 0, .50),
        },
        { ...style, backgroundColor: mix(style.backgroundColor, 255, .75) },
    ];
}

// Compare what is actually painted. Equal RGB steps can look very different across hues.
function oklab({ backgroundColor }: CategoryStyle) {
    const [r, g, b] = [1, 3, 5].map(index => {
        const channel = parseInt(backgroundColor.slice(index, index + 2), 16) / 255;
        return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
    });
    const l = Math.cbrt(.41222147 * r + .53633254 * g + .05144599 * b);
    const m = Math.cbrt(.21190350 * r + .68069955 * g + .10739696 * b);
    const s = Math.cbrt(.08830246 * r + .28171884 * g + .62997870 * b);
    return [
        .21045426 * l + .79361779 * m - .00407205 * s,
        1.97799850 * l - 2.42859221 * m + .45059371 * s,
        .02590404 * l + .78277177 * m - .80867577 * s,
    ];
}

function distance(a: number[], b: number[]) {
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

const MIN_SEPARATION = 0.065;
const presets = COLOR_PALETTE.map(swatch => ({ swatch, lab: oklab(swatch.style), shades: shades(swatch.style) }));

function separation(lab: number[], used: number[][]) {
    return Math.min(...used.map(other => distance(lab, other)));
}

export function scheduleCategoryStyles(categories: ScheduleCategoryDef[]) {
    const styles = new Map<ScheduleCategoryDef, CategoryStyle>();
    const used: number[][] = [];
    const overlaps: ScheduleCategoryDef[] = [];

    // Reserve every distinct choice first so a duplicate blue never takes another category's color.
    for (const category of categories) {
        const style = getScheduleCategoryStyle(category);
        const lab = oklab(style);
        if (separation(lab, used) >= MIN_SEPARATION) {
            styles.set(category, style);
            used.push(lab);
        } else {
            overlaps.push(category);
        }
    }

    for (const category of overlaps) {
        const original = getScheduleCategoryStyle(category);
        const target = oklab(original);
        // Prefer the same hue, then a nearby preset. If crowded, keep the widest gap available.
        const nearby = [...presets].sort((a, b) => distance(a.lab, target) - distance(b.lab, target));
        const options = [
            ...shades(original),
            ...nearby.map(item => item.swatch.style),
            ...nearby.flatMap(item => item.shades),
        ];
        let style = original;
        let bestGap = separation(target, used);
        for (const option of options) {
            const gap = separation(oklab(option), used);
            if (gap > bestGap) {
                style = option;
                bestGap = gap;
            }
            if (gap >= MIN_SEPARATION) break;
        }
        styles.set(category, style);
        used.push(oklab(style));
    }
    return styles;
}

export function nextScheduleColor(categories: ScheduleCategoryDef[]) {
    const used = Array.from(scheduleCategoryStyles(categories).values(), oklab);
    let choice = COLOR_PALETTE[categories.length % COLOR_PALETTE.length];
    let bestDistance = 0;
    for (const { swatch, lab } of presets) {
        const nearest = separation(lab, used);
        if (nearest > bestDistance) {
            bestDistance = nearest;
            choice = swatch;
        }
    }
    return choice;
}
