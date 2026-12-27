import type { Schemas } from '../api/client';
import type { Content, Quality, SavedCollection } from './types';

export const nameOf = (content: Content) => {
	if (content.kind === 'album') return content.details.release.title;
	return content.kind === 'playlist' ? content.details.playlist.name : content.details.title;
};

export const idOf = (content: Content) => {
	if (content.kind === 'album') return content.details.release.id;
	return content.kind === 'playlist' ? content.details.playlist.id : content.details.recording_id;
};

export function songsOf(content: Content): Schemas['Song'][] {
	if (content.kind === 'playlist') return content.details.songs;
	if (content.kind === 'song') return [content.details];
	const { id, title, cover_id } = content.details.release;
	return content.details.tracks.map(({ recording_id, title: name, artists, audio, added_by }) => ({
		recording_id, title: name, artists, audio, added_by, album: { id, title, cover_id }
	}));
}

export const coversOf = (content: Content) => {
	const covers = songsOf(content).map((song) => song.album.cover_id);
	if (content.kind === 'playlist') covers.push(...content.details.playlist.cover_ids);
	return covers.filter((id) => id != null);
};

/** Every file that the downloads need, once. The best quality that any of them asks for wins. */
export function neededSongs(collections: SavedCollection[]) {
	const needed = new Map<string, { song: Schemas['Song']; wanted: Quality }>();
	for (const collection of collections) {
		for (const song of songsOf(collection)) {
			// This device only converts FLAC. The server may have a smaller file of others.
			const quality = song.audio.format === 'flac' || song.audio.small_size ? collection.quality : 'original';
			const known = needed.get(song.audio.id);
			needed.set(song.audio.id, { song: known?.song ?? song, wanted: known?.wanted === 'original' ? 'original' : quality });
		}
	}
	return needed;
}

const unique = <T>(items: T[], key: (item: T) => string) => [...new Map(items.map((item) => [key(item), item])).values()];
const plain = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

/** Answers the questions of the app's screens from downloads alone. */
export function savedLibrary(collections: Content[]) {
	const albums = collections.flatMap((c) => (c.kind === 'album' ? [c.details] : []));
	const playlists = collections.flatMap((c) => (c.kind === 'playlist' ? [c.details] : []));
	const songs = unique(collections.flatMap(songsOf), (song) => song.recording_id);
	const releases = albums.map((album) => album.release);
	const artists = unique([...releases, ...songs].flatMap((item) => item.artists), (artist) => artist.id).map((artist) => ({
		id: artist.id,
		name: artist.name,
		song_count: songs.filter((song) => song.artists.some(({ id }) => id === artist.id)).length,
		release_count: releases.filter((release) => release.artists.some(({ id }) => id === artist.id)).length
	}));

	return {
		songs, releases, artists,
		playlists: playlists.map((details) => details.playlist),
		album: (id: string) => albums.find((album) => album.release.id === id),
		playlist: (id: string) => playlists.find((details) => details.playlist.id === id),
		artist(id: string) {
			const artist = artists.find((candidate) => candidate.id === id);
			if (!artist) return;
			const by = (item: { artists: { id: string }[] }) => item.artists.some((other) => other.id === id);
			const theirs = songs.filter(by);
			const own = releases.filter(by);
			const others = albums.filter((album) => !by(album.release) && album.tracks.some(by)).map((album) => album.release);
			return { artist, releases: own, appears_on: others, songs: theirs, tags: [] };
		},
		search(query: string) {
			const words = plain(query).split(/\s+/).filter(Boolean);
			const fits = (...texts: string[]) => words.every((word) => plain(texts.join(' ')).includes(word));
			const named = (item: { artists: { name: string }[] }) => item.artists.map((artist) => artist.name).join(' ');
			return {
				tags: [], // Songs are saved without theirs.
				artists: artists.filter((artist) => fits(artist.name)),
				releases: releases.filter((release) => fits(release.title, named(release))),
				songs: songs.filter((song) => fits(song.title, named(song), song.album.loose ? '' : song.album.title)).slice(0, 50)
			};
		}
	};
}
