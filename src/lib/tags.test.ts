import { expect, it } from 'vitest';
import { cleanTags, commonTags, shareTags, sharedTags, type NewTag } from './tags';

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
