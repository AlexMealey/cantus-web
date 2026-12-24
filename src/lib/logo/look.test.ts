import { expect, it } from 'vitest';
import { contrast } from '../theme/colour';
import { DUSK, PAPER } from './draw';
import { colours, season } from './look';

const on = (month: number, day: number) => new Date(2027, month - 1, day, 23, 59);

it('changes season on the first day of a month', () => {
	const starts = [[3, 'spring', 'winter'], [6, 'summer', 'spring'], [9, 'autumn', 'summer'], [12, 'winter', 'autumn']] as const;
	for (const [month, now, before] of starts) {
		expect(season(on(month, 1))).toBe(now);
		expect(season(new Date(2027, month - 1, 0))).toBe(before);
	}
	expect(season(on(1, 15))).toBe('winter');
	expect([3, 6, 9, 12].map((month) => season(on(month, 1), true))).toEqual(['autumn', 'winter', 'spring', 'summer']);
});

it('follows the device, the accent and the season', () => {
	const now = { look: 'auto', light: false, date: on(12, 24), south: false } as const;
	expect(colours(now)).toEqual({ ...DUSK, second: '#7fb4f0' });
	expect(colours({ ...now, light: true })).toEqual({ ...PAPER, second: '#3f5fa8' });
	expect(colours({ ...now, look: 'dusk', light: true })).toEqual(DUSK);
	expect(colours({ ...now, look: 'spring' }).second).toBe('#ff9fbd');
	expect(colours({ ...now, accent: '#80c0ff' }).main).toBe('#80c0ff');
	for (const accent of ['#ffffff', '#c8dc55', '#80c0ff']) {
		expect(contrast(colours({ ...now, light: true, accent }).main, PAPER.tile)).toBeGreaterThanOrEqual(3);
	}
});
