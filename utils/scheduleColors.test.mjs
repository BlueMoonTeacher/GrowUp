import assert from 'node:assert/strict';
import test from 'node:test';
import {
    COLOR_PALETTE, getCategoryHex, getScheduleCategoryStyle, nextScheduleColor, scheduleCategoryStyles,
} from './scheduleColors.ts';

function luminance(hex) {
    assert.match(hex, /^#[0-9a-f]{6}$/i);
    const [r, g, b] = [1, 3, 5].map(index => {
        const value = parseInt(hex.slice(index, index + 2), 16) / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

test('the color picker retains custom HEX values and existing class-only settings', () => {
    const blue = { colorClass: 'bg-blue-100 text-blue-800 border-blue-200' };
    assert.equal(getCategoryHex(blue), '#3B82F6');
    assert.equal(getCategoryHex({ ...blue, color: '#12bAcf' }), '#12bAcf');
    assert.equal(getCategoryHex({ ...blue, color: 'bad' }), '#3B82F6');
    assert.equal(getCategoryHex(), '#64748B');
    for (const { class: colorClass, hex } of COLOR_PALETTE) {
        assert.deepEqual(getScheduleCategoryStyle({ colorClass }), getScheduleCategoryStyle({ color: hex }));
    }
});

test('calendar text and outlines contrast with preset, custom and rebalanced fills', () => {
    const colors = [...COLOR_PALETTE.map(item => item.hex), '#f5f6f8', '#13032a', '#fbe0ef', '#222222'];
    const levels = ['00', '40', '80', 'c0', 'ff'];
    for (const r of levels) for (const g of levels) for (const b of levels) colors.push('#' + r + g + b);
    for (const hex of colors) {
        const categories = Array.from({ length: 3 }, () => ({ color: hex }));
        for (const { backgroundColor, color, borderColor } of scheduleCategoryStyles(categories).values()) {
            const light = luminance(backgroundColor) + 0.05;
            assert.ok(light / (luminance(color) + 0.05) >= 4.5, hex);
            assert.ok(light / (luminance(borderColor) + 0.05) >= 3, hex);
        }
    }
});

test('similar custom colors are balanced without changing stored choices or unrelated categories', () => {
    const categories = [
        { color: '#1258A6' }, { color: '#1258a5' }, { color: '#1258A6' },
        { colorClass: 'bg-gray-100 text-gray-800 border-gray-200' },
        { color: '#ef4444' },
    ];
    const original = structuredClone(categories);
    const styles = scheduleCategoryStyles(categories);
    assert.deepEqual(categories, original);
    assert.equal(new Set(categories.map(cat => styles.get(cat).backgroundColor)).size, categories.length);
    for (const i of [0, 3, 4]) assert.deepEqual(styles.get(categories[i]), getScheduleCategoryStyle(categories[i]));
    const reloaded = scheduleCategoryStyles(original);
    categories.forEach((cat, i) => assert.deepEqual(styles.get(cat), reloaded.get(original[i])));
});

test('the full palette stays distinct even with extra categories sharing any existing color', () => {
    const defaults = COLOR_PALETTE.map(item => ({ colorClass: item.class }));
    for (const { hex } of COLOR_PALETTE) {
        const categories = [...defaults, { color: hex }, { color: hex.toLowerCase() }, { color: hex }];
        const styles = scheduleCategoryStyles(categories);
        for (const cat of defaults) assert.deepEqual(styles.get(cat), getScheduleCategoryStyle(cat));
        assert.equal(new Set(categories.map(cat => styles.get(cat).backgroundColor)).size, categories.length, hex);
    }
});

test('new categories avoid near-duplicates and use the entire palette before repeating', () => {
    assert.notEqual(nextScheduleColor([{ color: '#3b82f5' }]).hex, '#3B82F6');
    const categories = [];
    for (let i = 0; i < COLOR_PALETTE.length; i++) {
        const swatch = nextScheduleColor(categories);
        categories.push({ colorClass: swatch.class });
    }
    const fills = categories.map(cat => getScheduleCategoryStyle(cat).backgroundColor);
    assert.equal(new Set(fills).size, COLOR_PALETTE.length);
    assert.ok(COLOR_PALETTE.includes(nextScheduleColor(categories)));
});
