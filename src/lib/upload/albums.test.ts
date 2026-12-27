import { expect, it } from 'vitest';
import { groupIntoAlbums, type Tags } from './albums';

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

it('keeps songs without an album apart, even in one folder', () => {
	const drafts = groupIntoAlbums([
		item('Demos/10 Last.mp3', { artists: ['Ana'] }), item('Demos/02 - Second.mp3', { title: 'Two', artists: ['Ben'], album: ' ' }), item('First.mp3')
	]);
	expect(drafts.map(({ loose, tracks }) => [loose, tracks.length, tracks[0].title, tracks[0].artists, tracks[0].untitled])).toEqual([
		[true, 1, 'Last', 'Ana', true], [true, 1, 'Two', 'Ben', false], [true, 1, 'First', '', true]
	]);
});

it('gives every song its own number when tags repeat them', () => {
	const [album] = groupIntoAlbums([item('b.mp3', { album: 'X', number: 1 }), item('a.mp3', { album: 'X', number: 1 })]);
	expect(album.tracks.map((t) => t.number)).toEqual([1, 2]);
});

it('lists every main artist, and calls only what says so a compilation', () => {
	const song = (path: string, artist: string, more: Partial<Tags> = {}) => item(path, { album: 'Mix', artists: [artist], ...more });
	expect(groupIntoAlbums([song('a.mp3', 'Ana feat. Cleo'), song('b.mp3', 'Ben'), song('c.mp3', 'ana')])[0])
		.toMatchObject({ kind: 'album', artists: 'Ana; Ben', unsorted: true });
	expect(groupIntoAlbums([song('a.mp3', 'Ana', { compilation: true, albumArtists: ['Various Artists'] }), song('b.mp3', 'Ben', { albumArtists: ['Various Artists'] })])[0])
		.toMatchObject({ kind: 'compilation', artists: 'Various Artists', unsorted: false });
	expect(groupIntoAlbums([song('a.mp3', 'Ana')])[0]).toMatchObject({ kind: 'single', title: 'Mix' });
});

it('takes guests from artists and titles', () => {
	const [album] = groupIntoAlbums([
		item('a.mp3', { album: 'X', title: 'One (feat. Ben)', artists: ['Ana'], albumArtists: ['Ana feat. Ben'], number: 1 }),
		item('b.mp3', { album: 'X', title: 'Two [feat. Cleo]', artists: ['Ana feat. Cleo'], albumArtists: ['Ana'], number: 2 })
	]);
	expect(album.artists).toBe('Ana');
	expect(album.tracks.map(({ title, artists }) => [title, artists])).toEqual([['One', 'Ana feat. Ben'], ['Two', 'Ana feat. Cleo']]);
});
