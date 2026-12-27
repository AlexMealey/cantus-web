import { expect, it, vi } from 'vitest';
import { groupIntoAlbums, type Tags } from '../upload/albums';
import type { Schemas } from '../api/client';

vi.mock('../app.svelte', () => ({ app: {} }));
vi.mock('../lookup.svelte', () => ({ lookup: { enabled: false } }));
vi.mock('../media.svelte', () => ({ media: { url: (_: string, id: string) => `/${id}` } }));
const { AlbumUpload, TrackUpload, uploads } = await import('../upload/uploads.svelte');

const form = (...songs: (Partial<Tags> & { name?: string })[]) => {
	const files = songs.map(({ name = 'song.flac', ...tags }) => ({ file: new File(['x'], name), tags: { artists: [], albumArtists: [], length: 200, ...tags } }));
	const [{ tracks, ...draft }] = groupIntoAlbums(files);
	return new AlbumUpload(draft, tracks.map((track) => new TrackUpload(track)));
};
const song = (number: number, title: string, artists: string[], guests: string[] = []) => ({ disc: 1, number, title, artists, guests, duration_ms: 200_000 });
const release: Schemas['FoundReleaseDetails'] = {
	id: 'mb', group_id: 'group', title: 'Real Tones', artists: ['Tristam'], kind: 'ep', year: 1999, tags: [],
	tracks: [song(1, 'Opening', ['Tristam'], ['Braken']), song(2, 'Closing', ['Tristam'])]
};

/** Answers in place of the server */
const api = (confident: boolean, replies: Record<string, unknown> = {}) => {
	const reply = async (path: string) => {
		const data = { '/api/v1/lookup/match-release': { confident, release }, '/api/v1/lookup/releases/{id}/cover': { id: 'cover' }, ...replies }[path];
		return { data, response: new Response() };
	};
	return { GET: async () => ({ response: new Response(null, { status: 404 }) }), POST: reply } as never;
};
const labels = (hints: { from: string; field: string; value: string }[]) => hints.map(({ from, field, value }) => `${from} ${field} ${value}`);
const tags = { album: 'Real Tones', artists: ['Tristam'], albumArtists: ['Tristam'] };

it('fills in only what the files did not say, and takes it back', async () => {
	const album = form({ ...tags, title: 'My own title', number: 1 }, { ...tags, name: '2 closing.flac', number: 2 });
	await album.look(api(true));
	expect(album).toMatchObject({ title: 'Real Tones', year: '1999', kind: 'ep', coverUrl: '/cover' });
	expect(album.tracks.map(({ title }) => title)).toEqual(['My own title', 'Closing']);
	expect(album.filled!.words).toEqual(['year', 'type', 'song titles', 'cover']);
	expect(labels(album.trackHints(album.tracks[0]))).toEqual(['musicbrainz title Opening', 'musicbrainz artists Tristam feat. Braken']);

	album.year = '2005';
	album.filled!.undo();
	expect(album).toMatchObject({ year: '2005', kind: 'album', coverUrl: '', filled: undefined });
	expect(album.tracks[1].title).toBe('closing');
});

it('leaves typed values alone', async () => {
	const album = form({ ...tags, name: 'a.flac' }, { ...tags, name: 'b.flac' });
	album.year = '2001';
	album.kind = 'single';
	album.tracks[0].title = 'Typed';
	await album.look(api(true));
	expect(album).toMatchObject({ year: '2001', kind: 'single' });
	expect(album.tracks.map(({ title }) => title)).toEqual(['Typed', 'Closing']);
	album.useAll();
	expect(album).toMatchObject({ year: '1999', kind: 'ep', differences: 0 });
	expect(album.tracks[0]).toMatchObject({ title: 'Opening', artists: 'Tristam feat. Braken' });
});

it('only suggests when it is not certain', async () => {
	const album = form({ ...tags, album: 'Real Tone', title: 'Opening', number: 1 }, { ...tags, title: 'Closing', number: 2 });
	await album.look(api(false));
	expect(album.filled).toBeUndefined();
	expect(labels(album.hints)).toEqual(['musicbrainz title Real Tones', 'musicbrainz type EP', 'musicbrainz year 1999']);
	album.hints[0].apply();
	expect(album.title).toBe('Real Tones');
	album.ignoreHints();
	expect(album.differences).toBe(0);
});

it('suggests artists from the library first, once', async () => {
	const album = form({ ...tags, albumArtists: ['Tristam,'], artists: ['Tristam,'], title: 'Opening' }, { ...tags, albumArtists: ['Tristam,'], title: 'Closing' });
	album.learn(['Tristam,'], [{ name: 'Tristam,', split: null, suggestions: [['Tristam']] }]);
	await album.look(api(false));
	expect(labels(album.hints).filter((label) => label.includes('artists'))).toEqual(['library artists Tristam']);
	album.hints[0].apply();
	expect(album.artists).toBe('Tristam');
	expect(album.tracks.map(({ artists }) => artists)).toEqual(['Tristam', 'Tristam']);
});

it('splits joint names from files, but not those that someone types', async () => {
	const joint = { name: 'Ana & Ben', split: ['Ana', 'Ben'], suggestions: [] };
	const album = form({ ...tags, artists: ['Ana & Ben'], albumArtists: ['Ana & Ben'], title: 'One' });
	album.learn([joint.name], [joint]);
	expect(album).toMatchObject({ artists: 'Ana; Ben' });
	album.artists = 'Ana & Ben';
	album.learn([joint.name], [joint]);
	expect(album.artists).toBe('Ana & Ben');
	expect(labels(album.hints)).toEqual(['library artists Ana; Ben']);

	// MusicBrainz knows them apart too.
	const other = form({ ...tags, artists: ['Tristam & Braken'], title: 'Opening' }, { ...tags, title: 'Closing' });
	await other.look(api(false));
	expect(other.tracks[0].artists).toBe('Tristam; Braken');
});

it('makes albums of songs without one, and keeps them apart otherwise', () => {
	const loose = (name: string, artist: string) => form({ name, artists: [artist] });
	uploads.albums = [loose('10 Last.mp3', 'Ana'), loose('2 Second.mp3', 'Ben feat. Cleo'), loose('1 First.mp3', 'Ana')];
	expect(uploads.loose).toHaveLength(3);
	uploads.makeAlbum(uploads.loose, 'Demos');
	expect(uploads.albums).toHaveLength(1);
	expect(uploads.albums[0]).toMatchObject({ loose: false, title: 'Demos', artists: 'Ana; Ben', kind: 'album' });
	expect(uploads.albums[0].tracks.map(({ number, title }) => [number, title])).toEqual([[1, 'First'], [2, 'Second'], [3, 'Last']]);
});

it('joins songs that MusicBrainz knows from the same album', async () => {
	const album = { id: 'mb', title: 'Real Tones', artists: ['Tristam'], kind: 'ep' };
	const find = (title: string, number: number) => {
		const found = { title, artists: ['Tristam'], guests: [], year: 1999, cover: null, album: { ...album, disc: 1, number } };
		return { GET: async () => ({ data: { confident: true, song: found }, response: new Response() }) } as never;
	};
	const songs = [form({ title: 'Closing', artists: ['Tristam'] }), form({ title: 'Opening', artists: ['Tristam'] })];
	uploads.albums = [...songs];
	await songs[0].look(find('Closing', 2));
	await songs[1].look(find('Opening', 1));
	expect(songs[0].year).toBe('1999');
	for (const each of songs) uploads.putOnAlbum(each);
	expect(uploads.albums).toHaveLength(1);
	expect(uploads.albums[0].edition).toBe('mb');
	expect(uploads.albums[0].tracks.map(({ number, title }) => [number, title])).toEqual([[1, 'Opening'], [2, 'Closing']]);
});
