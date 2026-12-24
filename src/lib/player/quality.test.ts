import { expect, it } from 'vitest';
import { wantsOriginal } from './quality.svelte';

it('lets a song differ from its album, unless everything is original', () => {
	const song = { recordingId: 'song', albumId: 'album' };
	const choices = { always: false, songs: {}, albums: [] as string[] };
	expect(wantsOriginal(choices, song)).toBe(false);
	expect(wantsOriginal({ ...choices, songs: { song: true } }, song)).toBe(true);
	expect(wantsOriginal({ ...choices, albums: ['album'] }, song)).toBe(true);
	expect(wantsOriginal({ ...choices, albums: ['album'], songs: { song: false } }, song)).toBe(false);
	expect(wantsOriginal({ always: true, albums: [], songs: { song: false } }, song)).toBe(true);
});
