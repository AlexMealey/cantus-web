import { expect, it } from 'vitest';
import { ARM, armAngle, CENTRE, LABEL, PIVOT, RECORD, REST } from './arm';

/** How far the needle is from the middle of the record */
function radius(angle: number) {
	const turn = (angle * Math.PI) / 180;
	const needle = { x: PIVOT.x - ARM * Math.sin(turn), y: PIVOT.y + ARM * Math.cos(turn) };
	return Math.hypot(needle.x - CENTRE.x, needle.y - CENTRE.y);
}

it('moves the needle from the edge to the label', () => {
	const places = [0, 0.25, 0.5, 0.75, 1].map((progress) => radius(armAngle(progress)));
	expect(places).toEqual([...places].sort((a, b) => b - a));
	expect(places[0]).toBeLessThan(RECORD);
	expect(places[4]).toBeGreaterThan(LABEL);
	expect(armAngle(NaN)).toBe(armAngle(0));
	expect(armAngle(2)).toBe(armAngle(1));
});

it('rests outside the record', () => expect(radius(REST)).toBeGreaterThan(RECORD + 40));
