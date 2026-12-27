import { goto } from '$app/navigation';
import { messageOf, unwrap, type Schemas } from '../api/client';
import { refreshAlbum, refreshSong } from '../albums/refresh';
import { app } from '../app.svelte';
import { library } from '../library.svelte';
import { getAlbum, getArtist, getPlaylist } from '../offline/library';
import { fromAlbum, fromSongs, type QueueItem } from '../player/items';
import { player } from '../player/player.svelte';
import { quality } from '../player/quality.svelte';
import { downloads } from '../offline/downloads.svelte';
import { openRecord } from '../record/open';
import { menu, type Action, type Target } from './menu.svelte';
import { songEditor } from './songEditor.svelte';

// What the menu offers for each kind of thing. `?do=` makes a page open one of its dialogs.

const goToArtists = (artists: Schemas['ArtistRef'][]): Action[] =>
	artists.map(({ id, name }) => ({ label: `Go to ${name}`, icon: 'artist', run: () => goto(`/artist/${id}`) }));

/** Says what a change of quality does, because it is not always heard at once. */
function sayQuality(original: boolean, saved: boolean) {
	void player.applyQuality();
	if (saved) menu.say('This device keeps playing its download');
	else menu.say(original ? 'High quality on this device' : 'Smaller files on this device');
}

const songQuality = (song: QueueItem): Action[] => {
	if (!song.audio.small_size || !quality.supported || quality.always) return [];
	const original = !quality.original(song);
	return [{
		label: original ? 'Play in high quality' : 'Play smaller file',
		icon: 'quality',
		run: () => {
			quality.setSong(song.recordingId, original);
			sayQuality(original, downloads.has(song.audioId));
		}
	}];
};

function albumQuality(id: string): Action[] {
	if (!quality.supported || quality.always) return [];
	const original = !quality.hasAlbum(id);
	return [{
		label: original ? 'Play album in high quality' : 'Play smaller files',
		icon: 'quality',
		run: async () => {
			try {
				const { tracks } = await getAlbum(id);
				quality.setAlbum(id, original, tracks.map((track) => track.recording_id));
				if (original && !tracks.some((track) => track.audio.small_size)) menu.say('There is only one version of these songs');
				else sayQuality(original, tracks.every((track) => downloads.has(track.audio.id)));
			} catch (e) {
				menu.say(messageOf(e));
			}
		}
	}];
}

export function songTarget(song: QueueItem, more: Action[] = []): Target {
	const { recordingId, title, artists, audio, album, albumId, coverId, loose } = song;
	const actions: Action[] = [
		...(loose ? [] : [{ label: 'Go to album', icon: 'album' as const, run: () => goto(`/album/${albumId}`) }]),
		...goToArtists(artists),
		...songQuality(song)
	];
	if (player.canChoose) {
		actions.unshift({ label: 'Song radio', icon: 'radio', run: () => player.radio(app.server!, song).catch((e) => menu.say(messageOf(e))) });
	}
	if (song.addedBy && app.canEdit(song.addedBy)) {
		actions.push({ label: 'Edit song', icon: 'edit', run: () => songEditor.open(song) });
		actions.push({ label: 'Update details', icon: 'refresh', run: () => refreshSong(song) });
	}
	if (loose && song.addedBy && mayDelete({ added_by: song.addedBy })) {
		actions.push({ label: 'Delete song', icon: 'delete', run: () => deleteSong(song) });
	}
	const details = { recording_id: recordingId, title, artists, audio, added_by: song.addedBy ?? '', album: { id: albumId, title: loose ? title : album, cover_id: coverId, loose } };
	return {
		title,
		song,
		songs: [song],
		download: { kind: 'song', id: recordingId, load: async () => ({ kind: 'song', details }) },
		actions: [...actions, ...more]
	};
}

/** The song that is playing */
export const playingTarget = (song: QueueItem) => songTarget(song, [{ label: 'Record view', icon: 'record', run: openRecord }]);

export const mayDelete = (release: Pick<Schemas['Release'], 'added_by'>) =>
	app.can('delete_any') || (app.can('upload') && release.added_by === app.user?.id);

/** Only for songs without an album. The others are deleted with theirs, or left out of it. */
function deleteSong({ recordingId, title, albumId }: QueueItem) {
	menu.ask({
		title: `Delete “${title}”?`,
		text: "It is deleted for everyone and leaves everyone's playlists. You can undo this for 30 days.",
		yes: 'Delete song',
		no: 'Keep it',
		run: async () => {
			await unwrap(app.api.DELETE('/api/v1/releases/{id}', { params: { path: { id: albumId } } }));
			player.remove((item) => item.recordingId === recordingId);
			menu.say('Song deleted. You can undo this in the history.');
			library.changed();
		}
	});
}

export function deleteAlbum({ id, title }: Schemas['Release']) {
	menu.ask({
		title: `Delete “${title}”?`,
		text: "Its songs are deleted for everyone, except those that are also on another album. They also leave everyone's playlists. You can undo this for 30 days.",
		yes: 'Delete album',
		no: 'Keep it',
		run: async () => {
			await unwrap(app.api.DELETE('/api/v1/releases/{id}', { params: { path: { id } } }));
			player.remove((item) => item.albumId === id);
			menu.say('Album deleted. You can undo this in the history.');
			library.changed();
			await goto('/');
		}
	});
}

export function albumTarget(release: Schemas['Release']): Target {
	const { id } = release;
	const actions = [...goToArtists(release.artists), ...albumQuality(id)];
	if (app.canEdit(release.added_by)) {
		actions.push({ label: 'Edit', icon: 'edit', run: () => goto(`/album/${id}/edit`) });
		actions.push({ label: 'Update details', icon: 'refresh', run: () => refreshAlbum(id) });
	}
	if (app.can('merge')) actions.push({ label: 'Combine', icon: 'combine', run: () => goto(`/album/${id}?do=combine`) });
	if (mayDelete(release)) actions.push({ label: 'Delete', icon: 'delete', run: () => deleteAlbum(release) });
	return {
		title: release.title,
		songs: async () => fromAlbum(await getAlbum(id)),
		download: { kind: 'album', id, load: async () => ({ kind: 'album', details: await getAlbum(id) }) },
		actions
	};
}

export function playlistTarget({ id, name, access, accent }: Schemas['Playlist']): Target {
	const ask = (what: string) => () => goto(`/playlist/${id}?do=${what}`);
	return {
		title: name,
		songs: async () => fromSongs((await getPlaylist(id)).songs).map((song) => ({ ...song, accent })),
		download: { kind: 'playlist', id, load: async () => ({ kind: 'playlist', details: await getPlaylist(id) }) },
		actions:
			access === 'owner'
				? [
						{ label: 'Share', icon: 'share', run: ask('share') },
						{ label: 'Edit', icon: 'edit', run: ask('edit') },
						{ label: 'Delete', icon: 'delete', run: ask('delete') }
					]
				: [{ label: 'Leave', icon: 'leave', run: ask('leave') }]
	};
}

export function artistTarget({ id, name }: { id: string; name: string }): Target {
	const actions: Action[] = [{ label: `Go to ${name}`, icon: 'artist', run: () => goto(`/artist/${id}`) }];
	if (app.can('edit_any')) actions.push({ label: 'Rename', icon: 'edit', run: () => goto(`/artist/${id}?do=rename`) });
	if (app.can('merge')) actions.push({ label: 'Combine', icon: 'combine', run: () => goto(`/artist/${id}?do=combine`) });
	return { title: name, songs: async () => fromSongs((await getArtist(id)).songs), actions };
}
