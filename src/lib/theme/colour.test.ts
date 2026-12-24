import { expect, it } from 'vitest';
import { contrast, readable, striking } from './colour';

const picture = (...colours: [number, number, number, number][]) =>
	new Uint8ClampedArray(colours.flatMap(([count, r, g, b]) => Array.from({ length: count }, () => [r, g, b, 255]).flat()));

it('keeps bright colours and lightens dark ones until they can be read', () => {
	expect(readable('#c8dc55')).toBe('#c8dc55');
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
