import { expect, it } from 'vitest';
import { discard, following, insert, moveInQueue, reorder, startQueue, type Queue } from './queue';

const album = ['a', 'b', 'c', 'd', 'e'];
const sorted = (items: string[]) => [...items].sort();
const current = (queue: Queue<string>) => queue.items[queue.index];

it('plays in order and stops at the end, unless looping', () => {
	const queue = startQueue(album, 3, false);
	const last = following(queue, 'off', false)!;
	expect(current(last)).toBe('e');
	expect(following(last, 'off', false)).toBeUndefined();
	expect(current(following(last, 'all', false)!)).toBe('a');
});

it('shuffles every song in once, starting with the chosen one', () => {
	const queue = startQueue(album, 2, true);
	expect(current(queue)).toBe('c');
	expect(sorted(queue.items)).toEqual(album);
	expect(queue.original).toEqual(album);
	expect(startQueue(album, undefined, true, () => 0.99).items[0]).toBe('e');
});

it('keeps the current song when shuffle changes, and returns to the original order', () => {
	const shuffled = reorder(startQueue(album, 1, false), true);
	expect(current(shuffled)).toBe('b');
	const later = following(shuffled, 'off', true)!;
	const back = reorder(later, false);
	expect(current(back)).toBe(current(later));
	expect(back.items).toEqual(album);
});

it('never repeats a song when a shuffled queue starts again', () => {
	for (let i = 0; i < 50; i++) {
		const end = { ...startQueue(['a', 'b', 'c'], 0, true), index: 2 };
		const again = following(end, 'all', true)!;
		expect(current(again)).not.toBe(current(end));
		expect(sorted(again.items)).toEqual(['a', 'b', 'c']);
	}
	expect(current(following(startQueue(['a'], 0, true), 'all', true)!)).toBe('a');
});

it('adds songs next or last, in both orders', () => {
	const queue = startQueue(['a', 'b', 'c'], 1, false);
	expect(insert(queue, ['x', 'y'], 'next').items).toEqual(['a', 'b', 'x', 'y', 'c']);
	const shuffled = insert(startQueue(['a', 'b', 'c'], 1, true), ['x'], 'next');
	expect(shuffled.items.slice(0, 2)).toEqual(['b', 'x']);
	expect(shuffled.original).toEqual(['a', 'b', 'x', 'c']);
	expect(insert(queue, ['x'], 'end').original).toEqual(['a', 'b', 'c', 'x']);
});

it('follows the current song while the queue is edited', () => {
	const queue = startQueue(album, 2, false);
	expect(current(moveInQueue(queue, 4, 0, false))).toBe('c');
	expect(moveInQueue(queue, 2, 0, false)).toMatchObject({ items: ['c', 'a', 'b', 'd', 'e'], index: 0 });
	const fewer = discard(queue, (item) => item < 'd');
	expect(fewer).toMatchObject({ items: ['c', 'd', 'e'], index: 0 });
});
