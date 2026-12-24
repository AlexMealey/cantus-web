export type Loop = 'off' | 'all' | 'one';

/** `items` are in playing order, `original` in the order without shuffle. Both hold the same objects. */
export type Queue<T> = { items: T[]; original: T[]; index: number };

type Random = () => number;

export const emptyQueue = <T>(): Queue<T> => ({ items: [], original: [], index: 0 });

function mixed<T>(items: T[], random: Random): T[] {
	const result = [...items];
	for (let i = result.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[result[i], result[j]] = [result[j], result[i]];
	}
	return result;
}

const without = <T>(items: T[], item: T) => items.filter((other) => other !== item);

/** Starts at `index`, or anywhere when shuffling without one. */
export function startQueue<T>(original: T[], index: number | undefined, shuffle: boolean, random: Random = Math.random): Queue<T> {
	if (!shuffle) return { items: original, original, index: index ?? 0 };
	const first = original[index ?? Math.floor(random() * original.length)];
	return { items: [first, ...mixed(without(original, first), random)], original, index: 0 };
}

/** Turns shuffle on or off without changing the current song. */
export function reorder<T>(queue: Queue<T>, shuffle: boolean, random: Random = Math.random): Queue<T> {
	if (!queue.items.length) return queue;
	return startQueue(queue.original, queue.original.indexOf(queue.items[queue.index]), shuffle, random);
}

/** The queue moved on by one song, or undefined at its end. */
export function following<T>(queue: Queue<T>, loop: Loop, shuffle: boolean, random: Random = Math.random): Queue<T> | undefined {
	if (queue.index + 1 < queue.items.length) return { ...queue, index: queue.index + 1 };
	if (loop === 'off' || !queue.items.length) return undefined;
	if (!shuffle || queue.items.length === 1) return { ...queue, index: 0 };
	// A new order each round, without the same song twice in a row.
	const last = queue.items[queue.index];
	const items = mixed(queue.items, random);
	if (items[0] === last) items.push(items.shift()!);
	return { ...queue, items, index: 0 };
}

/** Adds songs after the current one, or at the end. */
export function insert<T>(queue: Queue<T>, added: T[], where: 'next' | 'end'): Queue<T> {
	const put = (list: T[], at: number) => [...list.slice(0, at), ...added, ...list.slice(at)];
	const { items, original, index } = queue;
	if (where === 'end') return { items: put(items, items.length), original: put(original, original.length), index };
	return { items: put(items, index + 1), original: put(original, original.indexOf(items[index]) + 1), index };
}

/** Removes songs other than the current one. */
export function discard<T>(queue: Queue<T>, unwanted: (item: T) => boolean): Queue<T> {
	const current = queue.items[queue.index];
	const keep = (item: T) => item === current || !unwanted(item);
	const items = queue.items.filter(keep);
	return { items, original: queue.original.filter(keep), index: Math.max(0, items.indexOf(current)) };
}

export function moved<T>(items: T[], from: number, to: number): T[] {
	const result = [...items];
	result.splice(to, 0, ...result.splice(from, 1));
	return result;
}

export function moveInQueue<T>(queue: Queue<T>, from: number, to: number, shuffle: boolean): Queue<T> {
	const current = queue.items[queue.index];
	const items = moved(queue.items, from, to);
	return { items, original: shuffle ? queue.original : items, index: items.indexOf(current) };
}
