import { expect, it } from 'vitest';
import { lineAt, parseLrc, plainText, toLrc } from './lrc';

it('reads times, repeated lines and notes', () => {
	const lines = parseLrc('[ar: Ana]\n[00:12.5]Verse\n[01:02.00][00:20.250] Chorus <00:20.50>again\n[00:15]\nloose')!;
	expect(lines).toEqual([
		{ time: 12.5, text: 'Verse' },
		{ time: 15, text: '' },
		{ time: 20.25, text: 'Chorus again' },
		{ time: 62, text: 'Chorus again' }
	]);
	expect([0, 12.5, 14, 999].map((time) => lineAt(lines, time))).toEqual([-1, 0, 0, 3]);
	expect(parseLrc('[offset:+500]\n[00:01.00]x')![0].time).toBe(0.5);
});

it('leaves plain lyrics alone', () => {
	expect(parseLrc('Verse one\n[Chorus]\nLa')).toBeUndefined();
	expect(plainText('[ti: Song]\n[Chorus]\nLa')).toBe('[Chorus]\nLa');
});

it('writes what it reads', () => {
	const text = toLrc([{ text: 'One', timestamp: 1230 }, { text: ' Two', timestamp: 61_999 }]);
	expect(text).toBe('[00:01.23]One\n[01:02.00]Two');
	expect(parseLrc(text)![1]).toEqual({ time: 62, text: 'Two' });
});
