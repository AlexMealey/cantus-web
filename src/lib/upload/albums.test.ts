import { expect, it } from 'vitest';
import { groupIntoAlbums, joinArtists, splitArtists, type Tags } from './albums';

const item = (path: string, tags: Partial<Tags> = {}) => {
	const file = new File(['x'], path.split('/').pop()!);
	Object.defineProperty(file, 'webkitRelativePath', { value: path.includes('/') ? path : '' });
	return { file, tags: { artists: [], albumArtists: [], ...tags } };
};

it('puts the discs of one album together, in order', () => {
	const tags = { album: 'Double', albumArtists: ['Ana'], artists: ['Ana'], year: 1999 };
	const albums = groupIntoAlbums([
		item('Double/CD2/a.flac', { ...tags, disc: 2, number: 1, title: 'Third' }),
		item('Double/CD1/b.flac', { ...tags, disc: 1, number: 2, title: 'Second' }),
		item('Double/CD1/a.flac', { ...tags, album: 'DOUBLE', disc: 1, number: 1, title: 'First' })
	]);
	expect(albums).toHaveLength(1);
	expect(albums[0]).toMatchObject({ artists: 'Ana', year: '1999', kind: 'album' });
	expect(albums[0].tracks.map((t) => [t.disc, t.number, t.title])).toEqual([
		[1, 1, 'First'], [1, 2, 'Second'], [2, 1, 'Third']
	]);
});

it('keeps albums apart that only share a title', () => {
	const hits = (artist: string) => ({ album: 'Greatest Hits', artists: [artist], albumArtists: [artist] });
	expect(groupIntoAlbums([item('a.mp3', hits('Ana')), item('b.mp3', hits('Ben'))])).toHaveLength(2);
});

it('uses file names and folders when tags are missing', () => {
	const [album] = groupIntoAlbums([item('Demos/10 Last.mp3'), item('Demos/02 - Second.mp3'), item('Demos/1. First.mp3')]);
	expect(album.title).toBe('Demos');
	expect(album.tracks.map((t) => [t.number, t.title])).toEqual([[1, 'First'], [2, 'Second'], [3, 'Last']]);
});

it('gives every song its own number when tags repeat them', () => {
	const [album] = groupIntoAlbums([item('b.mp3', { album: 'X', number: 1 }), item('a.mp3', { album: 'X', number: 1 })]);
	expect(album.tracks.map((t) => t.number)).toEqual([1, 2]);
});

it('recognises compilations and singles', () => {
	const mixed = groupIntoAlbums([item('a.mp3', { album: 'Mix', artists: ['Ana'] }), item('b.mp3', { album: 'Mix', artists: ['Ben'] })]);
	expect(mixed[0]).toMatchObject({ kind: 'compilation', artists: 'Various Artists' });
	expect(groupIntoAlbums([item('Song.mp3', { artists: ['Ana'] })])[0]).toMatchObject({ kind: 'single', title: 'Song' });
});

it('separates artists only at semicolons', () => {
	const names = ['Earth, Wind & Fire', 'Ana'];
	expect(splitArtists(joinArtists(names))).toEqual(names);
	expect(splitArtists(' ; Ana ;')).toEqual(['Ana']);
});
