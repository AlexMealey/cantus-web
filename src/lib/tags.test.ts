import { expect, it } from 'vitest';
import type { Schemas } from './api/client';
import { byAlbum, cleanTags, commonTags, compareTags, shareTags, sharedTags, type NewTag } from './tags';

const genre = (name: string): NewTag => ({ name, kind: 'genre' });
const names = (tags: { name: string }[]) => tags.map((tag) => tag.name);

it('keeps one spelling of each tag', () => {
	expect(names(cleanTags(['Hip-Hop', 'hip  hop', ' ', 'x'.repeat(61), ' Deep   House '].map(genre)))).toEqual(['Hip-Hop', 'Deep House']);
});

it('changes what all songs share and leaves the rest alone', () => {
	const songs = [{ tags: [genre('Rock'), genre('Live')] }, { tags: [genre('rock')] }];
	expect(names(sharedTags(songs))).toEqual(['Rock']);
	shareTags(songs, [genre('Jazz')]);
	expect(songs.map((song) => names(song.tags))).toEqual([['Live', 'Jazz'], ['Jazz']]);
	expect(sharedTags([])).toEqual([]);
});

it('describes an album by the tags of most songs', () => {
	const tag = (id: string) => ({ id, name: id, kind: 'genre' as const });
	expect(names(commonTags([{ tags: [tag('a'), tag('b')] }, { tags: [tag('b')] }, {}]))).toEqual(['b']);
});

it('shows what changes about the tags of songs', () => {
	const songs = [{ tags: [genre('Ambient'), genre('Pop')] }, { tags: [genre('Ambient'), genre('Drone')] }];
	expect(compareTags(songs, [genre('pop')], [genre('drone'), genre('calm')])).toEqual([
		{ name: 'Pop', change: 'gone' },
		{ name: 'drone', change: 'new' },
		{ name: 'calm', change: 'new' },
		{ name: 'Ambient', change: undefined }
	]);
	// A tag that is removed and added stays.
	expect(compareTags(songs.slice(0, 1), [genre('pop')], [genre('pop')]).every(({ change }) => !change)).toBe(true);
});

it('sorts songs by album, and those without one last', () => {
	const song = (title: string, album: string, artist: string, loose = false) =>
		({ title, artists: [{ id: artist, name: artist }, { id: 'g', name: 'Guest', guest: true }], album: { id: album, title: album, loose } }) as Schemas['TaggedSong'];
	const groups = byAlbum([song('a', 'x', 'Ana', true), song('b', 'One', 'Ana'), song('c', 'Two', 'Ana'), song('d', 'One', 'Ana'), song('e', 'Two', 'Ben'), song('f', 'y', 'Ana', true)]);
	expect(groups.map(({ title, artist, songs }) => [title, artist, songs.map((song) => song.title).join('')])).toEqual([
		['One', 'Ana', 'bd'],
		['Two', 'Several artists', 'ce'],
		['Songs without an album', '', 'af']
	]);
});
