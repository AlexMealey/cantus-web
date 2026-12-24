import { expect, it } from 'vitest';
import { matchTracks } from './match';

const track = (disc: number, number: number, title: string) => ({ disc, number, title });
const found = [track(1, 1, 'Déjà Vu'), track(1, 2, 'Low Tide'), track(2, 1, 'Night Bus')];
const titles = (mine: ReturnType<typeof track>[]) => matchTracks(mine, found).map((entry) => entry?.title);

it('prefers titles over places', () => {
	expect(titles([track(1, 1, 'low tide'), track(1, 2, 'Deja vu!')])).toEqual(['Low Tide', 'Déjà Vu']);
});

it('uses places, then order, for unknown titles', () => {
	expect(titles([track(1, 1, 'Track 1'), track(1, 2, 'Track 2'), track(1, 3, 'Track 3')])).toEqual(['Déjà Vu', 'Low Tide', 'Night Bus']);
});

it('leaves songs alone that are not on the album', () => {
	expect(titles([track(1, 1, 'Low Tide'), track(1, 9, 'Bonus')])).toEqual(['Low Tide', undefined]);
});
