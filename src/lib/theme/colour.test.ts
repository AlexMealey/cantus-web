import { expect, it } from 'vitest';
import { contrast, darkened, fromHsv, hexIn, readable, striking, toHsv } from './colour';

const picture = (...colours: [number, number, number, number][]) =>
	new Uint8ClampedArray(colours.flatMap(([count, r, g, b]) => Array.from({ length: count }, () => [r, g, b, 255]).flat()));

it('keeps bright colours and lightens dark ones until they can be read', () => {
	for (const colour of ['#c8dc55', '#ff7d5c']) expect(readable(colour)).toBe(colour);
	for (const colour of ['#000000', '#0000ff', '#5a0a14', '#7a3cff', '#ffffff']) {
		expect(contrast(readable(colour), '#2b2b39')).toBeGreaterThanOrEqual(4.5);
		expect(contrast(readable(colour), '#11130a')).toBeGreaterThanOrEqual(4.5);
	}
});

it('finds the striking colour of a cover', () => {
	expect(striking(picture([80, 20, 20, 24], [20, 230, 40, 40]))).toBe('#e62828');
	expect(striking(picture([60, 10, 60, 200], [30, 200, 180, 190]))).toBe('#0a3cc8');
	expect(striking(picture([99, 120, 120, 122], [1, 100, 60, 60]))).toBeUndefined();
});

it('converts to hue, saturation and brightness and back', () => {
	expect(toHsv('#ff0000')).toEqual([0, 1, 1]);
	expect(toHsv('#0000ff')).toEqual([240, 1, 1]);
	expect(toHsv('#808080').slice(0, 2)).toEqual([0, 0]);
	for (const colour of ['#ff7d5c', '#3050ff', '#c8dc55', '#5fd3c8', '#a5057f', '#000000', '#ffffff', '#123456']) {
		expect(fromHsv(toHsv(colour))).toBe(colour);
	}
});

it('reads typed colours', () => {
	expect(hexIn(' FF7D5C')).toBe('#ff7d5c');
	expect(hexIn('#abc')).toBeUndefined();
	expect(hexIn('#abc', true)).toBe('#aabbcc');
	for (const wrong of ['', '#ff7d5', 'coral', '#ff7d5c0']) expect(hexIn(wrong, true)).toBeUndefined();
});

it('darkens colours until white words can be read on them', () => {
	for (const colour of ['#ffffff', '#ffe95c', '#c8dc55', '#e62828', '#101014']) {
		expect(contrast(darkened(colour, '#ffffff', 4.5), '#ffffff')).toBeGreaterThanOrEqual(4.5);
	}
	expect(darkened('#0a3cc8', '#ffffff', 4.5)).toBe('#0a3cc8');
});
