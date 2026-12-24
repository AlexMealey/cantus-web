import { Upload } from 'tus-js-client';
import { messageOf, unwrap, type Schemas } from '../api/client';
import { accessToken, authorizedApi } from '../auth/session';
import type { Account, SavedServer } from '../servers/db';
import { groupIntoAlbums, splitArtists, type AlbumDraft, type Kind, type TaggedFile } from './albums';
import { isAudio, prepareCover, readTags } from './files';

/** Two keep a connection busy between small files without making the server's disk jump around. */
const PARALLEL = 2;

const identity = (file: File) =>
	[file.webkitRelativePath || file.name, file.size, file.lastModified].join('/');

export class TrackUpload {
	title = $state('');
	artists = $state('');
	disc = $state(1);
	number = $state(1);
	state = $state<'waiting' | 'sending' | 'ready' | 'failed'>('waiting');
	progress = $state(0);
	error = $state('');
	result = $state.raw<Schemas['Upload']>();
	transfer?: Upload;

	constructor(
		readonly file: File,
		draft: Omit<AlbumDraft['tracks'][number], 'file'>
	) {
		Object.assign(this, draft);
	}
}

export class AlbumUpload {
	title = $state('');
	artists = $state('');
	year = $state('');
	kind = $state<Kind>('album');
	cover = $state.raw<Blob>();
	coverUrl = $state('');
	tracks = $state<TrackUpload[]>([]);
	publishing = $state(false);
	error = $state('');

	constructor({ tracks, cover, ...draft }: AlbumDraft) {
		Object.assign(this, draft);
		this.tracks = tracks.map(({ file, ...track }) => new TrackUpload(file, track));
		if (cover) void this.setCover(cover).catch(() => {}); // A broken picture inside a file is not worth an error.
	}

	get ready() {
		return this.tracks.length > 0 && this.tracks.every((track) => track.state === 'ready');
	}

	async setCover(picture: Blob) {
		const cover = await prepareCover(picture);
		this.clearCover();
		this.cover = cover;
		this.coverUrl = URL.createObjectURL(cover);
	}

	clearCover() {
		if (this.coverUrl) URL.revokeObjectURL(this.coverUrl);
		this.cover = undefined;
		this.coverUrl = '';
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
		this.skipped = files.length - audio.length;
		for (let i = audio.length; i--; ) if (known.has(identity(audio[i]))) audio.splice(i, 1);
		this.reading += audio.length;
		const tagged: TaggedFile[] = [];
		for (const file of audio) {
			tagged.push({ file, tags: await readTags(file) });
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

	/** Returns the new album's ID. */
	async publish(album: AlbumUpload): Promise<string | undefined> {
		const api = authorizedApi(this.owner!.server);
		album.publishing = true;
		album.error = '';
		try {
			let cover_id = null;
			if (album.cover) {
				const image = api.POST('/api/v1/images', {
					body: album.cover as never,
					bodySerializer: (body) => body,
					headers: { 'Content-Type': 'image/jpeg' }
				});
				cover_id = (await unwrap(image)).id;
			}
			const { release } = await unwrap(
				api.POST('/api/v1/releases', {
					body: {
						title: album.title,
						kind: album.kind,
						year: album.year ? Number(album.year) : null,
						artists: splitArtists(album.artists),
						cover_id,
						tracks: album.tracks.map((track) => ({
							upload_id: track.result!.id,
							disc: track.disc,
							number: track.number,
							title: track.title,
							artists: splitArtists(track.artists || album.artists)
						}))
					}
				})
			);
			album.clearCover();
			this.albums = this.albums.filter((other) => other !== album);
			return release.id;
		} catch (error) {
			album.error = messageOf(error);
		} finally {
			album.publishing = false;
		}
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
