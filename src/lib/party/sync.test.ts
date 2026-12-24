import { expect, it } from 'vitest';
import { Clock } from './clock';
import { correct, positionAt } from './sync';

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

it('corrects small differences with speed and large ones with a jump', () => {
	expect(correct(0.02, 1)).toBe(1);
	expect(correct(0.02, 0.98)).toBe(0.99);
	expect(correct(0.005, 0.98)).toBe(1);
	expect(correct(0.06, 1)).toBe(0.97);
	expect(correct(-0.15, 1)).toBe(1.05);
	expect(correct(1, 1)).toBe('jump');
	expect(correct(-1, 1)).toBe('jump');
	// It gets there within a few seconds.
	let [drift, speed, seconds] = [0.19, 1, 0];
	for (; Math.abs(drift) > 0.03 && seconds < 60; seconds += 0.25) {
		speed = correct(drift, speed) as number;
		drift += (speed - 1) * 0.25;
	}
	expect(seconds).toBeLessThan(6);
});
