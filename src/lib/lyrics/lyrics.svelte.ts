import { unwrap, type Schemas } from '../api/client';
import { app } from '../app.svelte';

export type LyricsTarget = {
	title: string;
	artist: string;
	seconds?: number;
	load: () => Promise<string>;
	save: (text: string) => Promise<void>;
};

/** The one dialog for lyrics. */
class LyricsDialog {
	target = $state.raw<LyricsTarget>();
	/** Goes up whenever lyrics are saved */
	version = $state(0);

	edit(target: LyricsTarget) {
		this.target = target;
	}

	/** For a song that is in the library already */
	editSong(id: string, title: string, artist: string, seconds: number) {
		const [api, params] = [app.api, { path: { id } }];
		this.edit({
			title,
			artist,
			seconds,
			load: async () => (await unwrap(api.GET('/api/v1/recordings/{id}/lyrics', { params }))).text,
			save: async (text) => void (await unwrap(api.PUT('/api/v1/recordings/{id}/lyrics', { params, body: { text } })))
		});
	}

	close() {
		this.target = undefined;
	}
}

export const lyrics = new LyricsDialog();

export const findLyrics = (title: string, artist: string, seconds?: number): Promise<Schemas['FoundLyrics'][]> => {
	const duration_ms = seconds ? Math.round(seconds * 1000) : undefined;
	return unwrap(app.api.GET('/api/v1/lookup/lyrics', { params: { query: { title, artist, duration_ms } } }));
};

/** Lyrics of exactly this song, which takes a single question. */
export async function exactLyrics(title: string, artist: string, seconds?: number): Promise<string | null | undefined> {
	if (!seconds || !title.trim() || !artist) return;
	const query = { title, artist, duration_ms: Math.round(seconds * 1000) };
	return (await unwrap(app.api.GET('/api/v1/lookup/lyrics/exact', { params: { query } }))).text;
}
