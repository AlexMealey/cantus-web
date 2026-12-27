import { unwrap, type Schemas } from '../api/client';
import { app } from '../app.svelte';
import { db } from '../servers/db';
import { orSaved } from './connection.svelte';
import { savedLibrary } from './contents';
import { downloads } from './downloads.svelte';

/** Straight from the database, since screens can ask before `downloads` has loaded. */
const saved = async () => {
	const collections = await db.collections.where({ owner: `${app.server!.id}.${app.user!.id}` }).toArray();
	return collections.length ? savedLibrary(collections.sort((a, b) => b.addedAt - a.addedAt)) : undefined;
};

// What the screens show, from the server or from downloads.

export function getAlbums(offset: number, limit: number) {
	const { api } = app;
	return orSaved<Schemas['ReleasePage']>(
		() => unwrap(api.GET('/api/v1/releases', { params: { query: { offset, limit } } })),
		async () => {
			const releases = (await saved())?.releases;
			return releases && { items: releases.slice(offset), total: releases.length };
		}
	);
}

/** Songs without an album, the newest first */
export function getLooseSongs(offset: number, limit: number) {
	const { api } = app;
	return orSaved<Schemas['SongPage']>(
		() => unwrap(api.GET('/api/v1/loose-songs', { params: { query: { offset, limit } } })),
		async () => {
			const songs = (await saved())?.songs.filter((song) => song.album.loose);
			return songs && { items: songs.slice(offset), total: songs.length };
		}
	);
}

export function getAlbum(id: string) {
	const { api } = app;
	return orSaved(
		async () => {
			const details = await unwrap(api.GET('/api/v1/releases/{id}', { params: { path: { id } } }));
			void downloads.refresh({ kind: 'album', details }).catch(() => {});
			return details;
		},
		async () => (await saved())?.album(id)
	);
}

export function getPlaylists() {
	const { api } = app;
	return orSaved(() => unwrap(api.GET('/api/v1/playlists')), async () => (await saved())?.playlists);
}

export function getPlaylist(id: string) {
	const { api } = app;
	return orSaved(
		async () => {
			const details = await unwrap(api.GET('/api/v1/playlists/{id}', { params: { path: { id } } }));
			void downloads.refresh({ kind: 'playlist', details }).catch(() => {});
			return details;
		},
		async () => (await saved())?.playlist(id)
	);
}

export function getArtists() {
	const { api } = app;
	return orSaved(
		() => unwrap(api.GET('/api/v1/artists', { params: { query: { limit: 200 } } })),
		async () => {
			const items = (await saved())?.artists;
			return items && { items, total: items.length };
		}
	);
}

export function getArtist(id: string) {
	const { api } = app;
	return orSaved(
		() => unwrap(api.GET('/api/v1/artists/{id}', { params: { path: { id } } })),
		async () => (await saved())?.artist(id)
	);
}

export function search(q: string) {
	const { api } = app;
	return orSaved(
		() => unwrap(api.GET('/api/v1/search', { params: { query: { q } } })),
		async () => (await saved())?.search(q)
	);
}

export function getLyrics(id: string) {
	const { api } = app;
	return orSaved(
		async () => {
			const lyrics = await unwrap(api.GET('/api/v1/recordings/{id}/lyrics', { params: { path: { id } } }));
			void downloads.rememberLyrics(id, lyrics.text).catch(() => {});
			return lyrics;
		},
		async () => {
			const text = downloads.lyrics(id);
			return text === undefined ? undefined : { text, can_edit: false };
		}
	);
}
