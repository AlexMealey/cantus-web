import { Upload } from 'tus-js-client';
import { AlbumForm, TrackForm } from '../albums/form.svelte';
import { messageOf, unwrap, type Schemas } from '../api/client';
import { accessToken, authorizedApi } from '../auth/session';
import type { Account, SavedServer } from '../servers/db';
import { listen } from '../duplicates/fingerprint';
import { groupIntoAlbums, type AlbumDraft, type TaggedFile } from './albums';
import { isAudio, lyricsFor, readTags } from './files';

/** Two keep a connection busy between small files without making the server's disk jump around. */
const PARALLEL = 2;

const identity = (file: File) =>
	[file.webkitRelativePath || file.name, file.size, file.lastModified].join('/');

export class TrackUpload extends TrackForm {
	state = $state<'waiting' | 'sending' | 'ready' | 'failed'>('waiting');
	progress = $state(0);
	error = $state('');
	result = $state.raw<Schemas['Upload']>();
	lyrics = $state('');
	transfer?: Upload;
	/** What it sounds like, once this device has listened to it */
	fingerprint?: Promise<string>;

	constructor(
		readonly file: File,
		draft: Omit<AlbumDraft['tracks'][number], 'file'>
	) {
		super();
		Object.assign(this, draft);
	}

	get seconds() {
		const audio = this.result?.audio;
		return audio ? audio.duration_ms / 1000 : undefined;
	}

	async loadLyrics() {
		return this.lyrics;
	}

	async saveLyrics(text: string) {
		this.lyrics = text;
	}
}

export class AlbumUpload extends AlbumForm<TrackUpload> {
	/** Whether the server should convert songs to Opus */
	convert = $state(true);
	/** Whether it also keeps the originals of converted songs. FLAC loses quality, and the others lost it before. */
	keepLossless = $state(true);
	keepLossy = $state(false);

	constructor({ tracks, cover, ...draft }: AlbumDraft) {
		super();
		Object.assign(this, draft);
		this.tracks = tracks.map(({ file, ...track }) => new TrackUpload(file, track));
		if (cover) void this.setCover(cover).catch(() => {}); // A broken picture inside a file is not worth an error.
	}

	get ready() {
		return this.tracks.length > 0 && this.tracks.every((track) => track.state === 'ready');
	}

	/** The songs that the server can convert, and what that saves */
	get convertible() {
		const songs = this.tracks.flatMap(({ result }) => (result?.audio && result.smaller_size ? [result] : []));
		const sum = (sizes: number[]) => sizes.reduce((total, size) => total + size, 0);
		return {
			count: songs.length,
			size: sum(songs.map((song) => song.audio!.size)),
			smaller: sum(songs.map((song) => song.smaller_size!)),
			/** New songs that would not become smaller */
			others: this.tracks.filter(({ result }) => result?.audio && !result.existing && !result.smaller_size).length,
			/** The formats of originals that can be deleted afterwards */
			lossless: songs.some((song) => song.original_optional && song.audio!.format === 'flac'),
			lossy: ['mp3', 'm4a'].filter((format) =>
				songs.some((song) => song.original_optional && song.audio!.format === format)
			)
		};
	}

	publish(server: SavedServer) {
		return this.saving(async () => {
			const api = authorizedApi(server);
			const info = await this.info(api);
			const tracks = [];
			for (const track of this.tracks) {
				const place = { upload_id: track.result!.id, ...this.place(track), lyrics: track.lyrics || null };
				// Songs that this device cannot listen to can be compared later, on another one.
				const fingerprint = (await track.fingerprint?.catch(() => '')) || null;
				tracks.push({ ...place, fingerprint });
			}
			const sizes = { make_smaller: this.convert, keep_lossless: this.keepLossless, keep_lossy: this.keepLossy };
			return unwrap(api.POST('/api/v1/releases', { body: { ...info, tracks, ...sizes } }));
		});
	}
}

/** Everything being added. It lives outside the page, so uploads continue while browsing. */
class Uploads {
	albums = $state<AlbumUpload[]>([]);
	reading = $state(0);
	skipped = $state(0);
	private owner?: { server: SavedServer; user: Account };

	get unfinished() {
		return this.albums.length > 0 || this.reading > 0;
	}

	async add(files: File[], server: SavedServer, user: Account) {
		this.owner = { server, user };
		// Choosing the same file twice would send it twice.
		const known = new Set(this.albums.flatMap((album) => album.tracks.map((track) => identity(track.file))));
		const audio = files.filter(isAudio);
		const { lyrics, used } = await lyricsFor(audio, files);
		this.skipped = files.length - audio.length - used;
		for (let i = audio.length; i--; ) if (known.has(identity(audio[i]))) audio.splice(i, 1);
		this.reading += audio.length;
		const tagged: TaggedFile[] = [];
		for (const file of audio) {
			const tags = await readTags(file);
			tagged.push({ file, tags: { ...tags, lyrics: lyrics.get(file) || tags.lyrics } });
			this.reading--;
		}
		if (this.owner?.user.id !== user.id) return; // Signed out in the meantime.
		this.albums.push(...groupIntoAlbums(tagged).map((draft) => new AlbumUpload(draft)));
		this.startNext();
	}

	private startNext() {
		const tracks = this.albums.flatMap((album) => album.tracks);
		let free = PARALLEL - tracks.filter((track) => track.state === 'sending').length;
		for (const track of tracks) {
			if (free <= 0) return;
			if (track.state !== 'waiting') continue;
			free--;
			void this.send(track);
		}
	}

	private async send(track: TrackUpload) {
		const { server, user } = this.owner!;
		track.state = 'sending';
		track.error = '';
		try {
			const url = await new Promise<string>((resolve, reject) => {
				const transfer = new Upload(track.file, {
					endpoint: `${server.origin}/api/v1/uploads`,
					metadata: { filename: track.file.name },
					retryDelays: [0, 1000, 3000, 5000, 10_000, 20_000, 30_000, 60_000],
					// Choosing the same file again after a reload continues where it stopped.
					fingerprint: async (file) => ['cantus', server.id, user.id, identity(file as File)].join('/'),
					onBeforeRequest: async (request) => {
						request.setHeader('Authorization', `Bearer ${await accessToken(server)}`);
					},
					onProgress: (sent, total) => (track.progress = sent / total),
					onSuccess: () => resolve(transfer.url!),
					onError: reject
				});
				track.transfer = transfer;
				transfer.findPreviousUploads().then((previous) => {
					if (previous[0]) transfer.resumeFromPreviousUpload(previous[0]);
					transfer.start();
				}, reject);
			});
			const id = url.split('/').pop()!;
			track.result = await unwrap(authorizedApi(server).GET('/api/v1/uploads/{id}', { params: { path: { id } } }));
			if (track.result.state !== 'ready') throw new Error(track.result.error ?? 'The server could not check this file.');
			track.progress = 1;
			track.state = 'ready';
			// Known audio was compared when it was first added.
			const { audio, existing } = track.result;
			if (audio && !existing) track.fingerprint = listen(async () => track.file, audio.duration_ms / 1000);
		} catch (error) {
			track.state = 'failed';
			track.error = explain(error);
		}
		this.startNext();
	}

	retry(track: TrackUpload) {
		track.state = 'waiting';
		this.startNext();
	}

	removeTrack(album: AlbumUpload, track: TrackUpload) {
		album.tracks = album.tracks.filter((other) => other !== track);
		// Forgotten uploads expire on the server, so a failure here does no harm.
		void track.transfer?.abort(true).catch(() => {});
		if (!album.tracks.length) this.removeAlbum(album);
		this.startNext();
	}

	removeAlbum(album: AlbumUpload) {
		for (const track of album.tracks) void track.transfer?.abort(true).catch(() => {});
		album.clearCover();
		this.albums = this.albums.filter((other) => other !== album);
		this.startNext();
	}

	/** Returns the new album. */
	async publish(album: AlbumUpload) {
		const published = await album.publish(this.owner!.server);
		if (published) {
			album.clearCover();
			this.albums = this.albums.filter((other) => other !== album);
		}
		return published;
	}

	/** Forgets everything after signing out. The server keeps partial uploads for a week. */
	reset() {
		this.owner = undefined;
		for (const album of this.albums) {
			for (const track of album.tracks) void track.transfer?.abort().catch(() => {});
			album.clearCover();
		}
		this.albums = [];
		this.skipped = 0;
	}
}

/** The upload library puts the server's reply inside a technical message. */
function explain(error: unknown): string {
	const response = (error as { originalResponse?: { getBody(): string } | null }).originalResponse;
	if (response === undefined) return messageOf(error);
	try {
		return JSON.parse(response!.getBody()).error.message;
	} catch {
		return 'The connection was lost. Try again to continue where it stopped.';
	}
}

export const uploads = new Uploads();
