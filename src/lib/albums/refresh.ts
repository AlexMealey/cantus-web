import { goto } from '$app/navigation';
import { ApiError, messageOf, unwrap, type Schemas } from '../api/client';
import { app } from '../app.svelte';
import { library } from '../library.svelte';
import type { QueueItem } from '../player/items';
import { player } from '../player/player.svelte';
import { menu } from '../ui/menu.svelte';
import { songEditor } from '../ui/songEditor.svelte';
import { SavedAlbum } from './form.svelte';

// Replaces details of music in the library with those on MusicBrainz. Only a certain match
// is saved at once. Otherwise a person decides, in the form for editing it.

const DONE = 'Updated from MusicBrainz. You can undo this in the history.';
const SAME = 'Nothing to update: MusicBrainz says the same.';
let busy = false;

async function run(work: () => Promise<string | undefined>) {
	if (busy) return menu.say('Still busy with the last update');
	busy = true;
	menu.say('Asking MusicBrainz…');
	try {
		menu.say((await work()) ?? '');
	} catch (e) {
		menu.say(messageOf(e));
	}
	busy = false;
}

/** Stores a cover for music that has none. Not having one is no reason to give up. */
async function findCover(cover: Schemas['CoverSource'] | null | undefined) {
	if (!cover) return null;
	const params = { path: { id: cover.id }, query: { group: cover.group_id ?? undefined } };
	try {
		return (await unwrap(app.api.POST('/api/v1/lookup/releases/{id}/cover', { params }))).id;
	} catch (e) {
		if (e instanceof ApiError) return null;
		throw e;
	}
}

export const refreshAlbum = (id: string) =>
	run(async () => {
		const params = { path: { id } };
		const before = await unwrap(app.api.GET('/api/v1/releases/{id}', { params }));
		const { title, artists, cover_id } = before.release;
		const body = { title, artist: artists[0]?.name ?? '', durations_ms: before.tracks.map(({ audio }) => audio.duration_ms) };
		const { confident, release } = await unwrap(app.api.POST('/api/v1/lookup/match-release', { body }));
		if (!confident || !release) {
			await goto(`/album/${id}/edit?do=find`);
			return 'No certain match. Choose the right album.';
		}
		const form = new SavedAlbum(app.server!, before);
		form.fill(release);
		for (const track of form.tracks) if (!track.tags.length) track.tags = release.tags.map(({ name, kind }) => ({ name, kind }));
		if (!cover_id) form.useStoredCover(await findCover(release));
		const after = await form.save();
		if (!after) return form.error;
		if (JSON.stringify(after) === JSON.stringify(before)) return SAME;
		for (const track of after.tracks) {
			player.correct(track.recording_id, { title: track.title, artists: track.artists, album: after.release.title, coverId: after.release.cover_id });
		}
		library.changed();
		return DONE;
	});

export const refreshSong = (item: QueueItem) =>
	run(async () => {
		const params = { path: { id: item.recordingId } };
		const before = await unwrap(app.api.GET('/api/v1/recordings/{id}', { params }));
		const query = { title: before.title, artist: before.artists[0]?.name ?? '', duration_ms: before.audio.duration_ms };
		const { confident, song } = await unwrap(app.api.GET('/api/v1/lookup/match-song', { params: { query } }));
		if (!song) return 'MusicBrainz does not know this song.';
		if (!confident) {
			songEditor.open(item, song);
			return;
		}
		const { title, artists, guests } = song;
		// Other songs have the cover and year of their album.
		const own = item.loose ? { cover_id: before.album.cover_id ?? (await findCover(song.cover)), year: song.year ?? before.year ?? null } : undefined;
		const after = await unwrap(app.api.PUT('/api/v1/recordings/{id}', { params, body: { title, artists, guests, own } }));
		if (JSON.stringify(after) === JSON.stringify(before)) return SAME;
		player.correct(item.recordingId, { title: after.title, artists: after.artists, ...(own && { coverId: own.cover_id }) });
		library.changed();
		return DONE;
	});
