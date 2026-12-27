import { expect, it } from 'vitest';
import { Clock } from './clock';
import { isFinishing, positionAt, startFrom } from './sync';

it('estimates the server clock from the fastest answer', () => {
	let local = 1000;
	const clock = new Clock(() => local);
	expect(clock.known).toBe(false);
	// The server is 5000 ahead. One answer takes 400 ms, nearly all of it on the way back.
	clock.add(600, 5610);
	expect(clock.now()).toBeCloseTo(5810);
	local = 2020;
	clock.add(2000, 7010);
	expect(clock.now()).toBeCloseTo(7020);
	local = 3000;
	expect(clock.now()).toBeCloseTo(8000);
	// Old answers are forgotten, because clocks do not run equally fast.
	for (let i = 0; i < 10; i++) clock.add(local - 100, 9950);
	expect(clock.now()).toBeCloseTo(10_000);
});

it('knows where the song should be', () => {
	const timeline = { playing: true, waiting: false, position_ms: 2000, since_ms: 10_000 };
	expect(positionAt(timeline, 9000)).toBe(2);
	expect(positionAt(timeline, 11_500)).toBe(3.5);
	expect(positionAt({ ...timeline, waiting: true }, 11_500)).toBe(2);
	expect(positionAt({ ...timeline, playing: false }, 11_500)).toBe(2);
});

it('starts on time, but never skips a beginning', () => {
	const party = { slack: 1, along: false, lead: 0.08 };
	expect(startFrom(0, 0, party)).toBeUndefined();
	expect(startFrom(0, 0.7, party)).toBeUndefined();
	expect(startFrom(0, 20, party)).toBeCloseTo(20.08);
	expect(startFrom(12, 12.05, party)).toBeUndefined();
	expect(startFrom(12, 12.5, party)).toBeCloseTo(12.58);
	// The same song once more
	expect(startFrom(180, 0.4, party)).toBe(0);
	const along = { slack: 3, along: true, lead: 0.08 };
	expect(startFrom(12, 14, along)).toBeUndefined();
	expect(startFrom(12, 16, along)).toBeCloseTo(16.08);
});

it('lets a song finish after the others have gone on', () => {
	expect(isFinishing(179.5, 180, 0, { slack: 1, same: false })).toBe(true);
	expect(isFinishing(90, 180, 0, { slack: 1, same: false })).toBe(false);
	// It repeats, or the queue has ended.
	expect(isFinishing(179.5, 180, 0, { slack: 1, same: true })).toBe(true);
	// Nothing has changed.
	expect(isFinishing(179.5, 180, 179.8, { slack: 1, same: true })).toBe(false);
	// Someone jumped back.
	expect(isFinishing(179.5, 180, 60, { slack: 1, same: true })).toBe(false);
	expect(isFinishing(0, NaN, 0, { slack: 1, same: false })).toBe(false);
});
