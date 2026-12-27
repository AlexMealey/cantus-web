import { describe, expect, it } from 'vitest';
import { armAngle, CLOSEUP, needle, TURNTABLE, type Deck } from './arm';

/** How far the needle is from the middle of the record */
function radius(angle: number, deck: Deck) {
	const { x, y } = needle(angle, deck);
	return Math.hypot(x - deck.centre.x, y - deck.centre.y);
}
const steps = Array.from({ length: 21 }, (_, i) => i / 20);

describe.each([['turntable', TURNTABLE], ['close-up', CLOSEUP]])('%s', (_, deck) => {
	it('moves the needle from the edge to the label', () => {
		const places = steps.map((progress) => radius(armAngle(progress, deck), deck));
		expect(places).toEqual([...places].sort((a, b) => b - a));
		expect(places[0]).toBeLessThan(deck.record);
		expect(places.at(-1)).toBeGreaterThan(deck.label);
		expect(armAngle(NaN, deck)).toBe(armAngle(0, deck));
		expect(armAngle(2, deck)).toBe(armAngle(1, deck));
	});

	it('rests outside the record', () => expect(radius(deck.rest, deck)).toBeGreaterThan(deck.record * 1.05));
});

// The same places as in scenes/CloseUp.svelte, in hundredths of the shorter side of the screen
it.each([[1920, 1080], [1280, 720], [1024, 768], [2560, 1080], [412, 839], [768, 1024], [320, 568]])('keeps the close-up needle on a screen of %i by %i', (w, h) => {
	const unit = Math.min(w, h) / 100;
	const [width, height] = [w / unit, h / unit];
	const upright = h > w;
	const middle = upright ? { x: 50, y: height * 0.44 + 80 } : { x: width * 0.34 + 80, y: 45 };
	for (const progress of steps) {
		const at = needle(armAngle(progress, CLOSEUP), CLOSEUP);
		const [dx, dy] = [(at.x - 500) * 0.16, (at.y - 500) * 0.16];
		const x = middle.x + (upright ? -dy : dx);
		const y = middle.y + (upright ? dx : dy);
		expect(x).toBeGreaterThan(5);
		expect(x).toBeLessThan(width - 5);
		expect(y).toBeGreaterThan(5);
		expect(y).toBeLessThan(height - 5);
	}
});
