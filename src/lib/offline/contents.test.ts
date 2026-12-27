import { expect, it } from 'vitest';
import type { Schemas } from '../api/client';
import { neededSongs, savedLibrary } from './contents';
import type { Quality, SavedCollection } from './types';

const ana = { id: 'ana', name: 'Ána' };
const ben = { id: 'ben', name: 'Ben' };
const audio = (id: string, format: 'flac' | 'mp3') => ({ id, format, size: 1, duration_ms: 1000, bitrate: 1, sample_rate: 44100, channels: 2 });
const song = (id: string, format: 'flac' | 'mp3', artists = [ana]) =>
	({ recording_id: id, title: `Song ${id}`, artists, audio: audio(`file-${id}`, format), album: { id: 'other', title: 'Other', cover_id: null } }) as Schemas['Song'];
const album = {
	release: { id: 'album', title: 'Déjà Vu', artists: [ana], cover_id: 'cover' },
	tracks: [song('1', 'flac'), song('2', 'mp3', [ben])]
} as unknown as Schemas['ReleaseDetails'];
const base = { key: '', owner: '', id: '', addedAt: 0, checkedAt: 0 };
const all: SavedCollection[] = [
	{ ...base, kind: 'album', details: album, quality: 'opus' },
	{ ...base, kind: 'song', details: song('3', 'flac', [ben]), quality: 'opus' }
];

it('needs each file once, in the best quality anyone asked for', () => {
	const wanted = (more: SavedCollection[] = []) => [...neededSongs([...all, ...more])].map(([id, need]) => [id, need.wanted]);
	expect(wanted()).toEqual([['file-1', 'opus'], ['file-2', 'original'], ['file-3', 'opus']]);
	const again = { ...base, kind: 'song', details: song('1', 'flac'), quality: 'original' as Quality } as SavedCollection;
	expect(wanted([again])[0]).toEqual(['file-1', 'original']);
	expect(neededSongs([again, ...all]).get('file-1')!.wanted).toBe('original');
});

it('takes the smaller file of a compressed song if the server has one', () => {
	const large = song('4', 'mp3');
	large.audio.small_size = 1;
	const saved = { ...base, kind: 'song', details: large, quality: 'opus' } as SavedCollection;
	expect(neededSongs([saved]).get('file-4')!.wanted).toBe('opus');
});

it('finds artists and songs without a server', () => {
	const library = savedLibrary(all);
	expect(library.artist('ana')).toMatchObject({ releases: [{ id: 'album' }], appears_on: [], songs: [{ recording_id: '1' }] });
	expect(library.artist('ben')).toMatchObject({ releases: [], appears_on: [{ id: 'album' }], songs: [{ recording_id: '2' }, { recording_id: '3' }] });
	expect(library.artist('nobody')).toBeUndefined();
	expect(library.search('deja ANA').songs.map((found) => found.recording_id)).toEqual(['1']);
	expect(library.search('ben').artists).toMatchObject([{ id: 'ben', song_count: 2 }]);
});

it('keeps songs without an album, and guests, apart from albums', () => {
	const guest = { ...ben, guest: true };
	const alone = song('5', 'flac', [ana, guest]);
	alone.album = { id: 'hidden', title: 'Song 5', cover_id: null, loose: true };
	const library = savedLibrary([...all, { ...base, kind: 'song', details: alone, quality: 'opus' } as SavedCollection]);
	expect(library.releases.map(({ id }) => id)).toEqual(['album']);
	expect(library.songs.filter((saved) => saved.album.loose).map((saved) => saved.recording_id)).toEqual(['5']);
	expect(library.artists.find(({ id }) => id === 'ben')).toEqual({ ...ben, song_count: 3, release_count: 0 });
	expect(library.artist('ben')!.songs.map((saved) => saved.recording_id)).toContain('5');
});
