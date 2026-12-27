import { liveQuery, type Subscription } from 'dexie';
import { ApiError, messageOf, unwrap } from '../api/client';
import { app } from '../app.svelte';
import { authorizedApi } from '../auth/session';
import { media } from '../media.svelte';
import { load, save } from '../preferences';
import { db, type Account, type SavedServer } from '../servers/db';
import { coversOf, idOf, neededSongs, songsOf } from './contents';
import { canConvert, convert } from './convert';
import { deleteFile, deleteOthers, readFile, supported, writeFile } from './files';
import type { Content, Kind, Quality, SavedCollection, SavedSong } from './types';

const PREFERENCES = 'cantus.downloads';
const DAY = 24 * 60 * 60 * 1000;
/** Gives up on a connection that delivers nothing for this long. */
const STALLED = 30_000;
const RETRY = 30_000;

/** Only some browsers, mostly on Android, say how they are connected. */
const network = () => (navigator as { connection?: EventTarget & { type?: string } }).connection;

class Downloads {
	collections = $state.raw<SavedCollection[]>([]);
	private songs = $state.raw(new Map<string, SavedSong>());
	/** The song being worked on in this tab */
	active = $state<{ audioId: string; progress: number; converting: boolean }>();
	/** Why nothing is happening although songs are waiting */
	problem = $state('');
	/** Whether this browser can make smaller files */
	canConvert = $state(false);
	private preferences = $state.raw(load(PREFERENCES, { quality: 'original' as Quality, wifiOnly: true }));

	private account?: { server: SavedServer; owner: string };
	private stop = new AbortController();
	private subscription?: Subscription;
	private running = false;
	private again = false;
	private retry?: ReturnType<typeof setTimeout>;
	/** Addresses of songs that were played or are next */
	private urls = new Map<string, Promise<string>>();

	readonly supported = typeof navigator !== 'undefined' && supported();
	readonly knowsWifi = typeof navigator !== 'undefined' && !!network()?.type;

	get quality() {
		return this.preferences.quality;
	}

	get wifiOnly() {
		return this.preferences.wifiOnly;
	}

	set(change: Partial<{ quality: Quality; wifiOnly: boolean }>) {
		this.preferences = { ...this.preferences, ...change };
		save(PREFERENCES, this.preferences);
		this.wake();
	}

	get size() {
		return [...this.songs.values()].reduce((sum, song) => sum + (song.file?.size ?? 0), 0);
	}

	get waiting() {
		return [...this.songs.values()].filter((song) => song.state === 'waiting').length;
	}

	/** Follows one account until the returned function is called. */
	open(server: SavedServer, user: Account) {
		if (!this.supported) return () => {};
		const owner = `${server.id}.${user.id}`;
		this.account = { server, owner };
		this.stop = new AbortController();
		this.subscription = liveQuery(async () => ({
			collections: await db.collections.where({ owner }).toArray(),
			songs: await db.songs.where({ owner }).toArray(),
			pictures: await db.pictures.where({ owner }).toArray()
		})).subscribe(({ collections, songs, pictures }) => {
			this.collections = collections.sort((a, b) => b.addedAt - a.addedAt);
			this.songs = new Map(songs.map((song) => [song.audioId, song]));
			for (const { id, blob } of pictures) if (!media.pictures.has(id)) media.pictures.set(id, URL.createObjectURL(blob));
		});
		const awake = () => void this.sync().catch(() => {}).then(() => this.wake());
		addEventListener('online', awake);
		network()?.addEventListener('change', awake);
		void canConvert().then((can) => (this.canConvert = can));
		void this.tidy().catch(() => {}).then(awake);
		return () => {
			removeEventListener('online', awake);
			network()?.removeEventListener('change', awake);
			this.subscription?.unsubscribe();
			this.stop.abort();
			clearTimeout(this.retry);
			for (const url of media.pictures.values()) URL.revokeObjectURL(url);
			media.pictures.clear();
			for (const url of this.urls.values()) void url.then(URL.revokeObjectURL, () => {});
			this.urls.clear();
			this.account = undefined;
			this.collections = [];
			this.songs = new Map();
			this.active = undefined;
			this.problem = '';
		};
	}

	find(kind: Kind, id: string) {
		return this.collections.find((collection) => collection.kind === kind && collection.id === id);
	}

	/** Whether the song can be played without a connection */
	has(audioId: string) {
		return !!this.songs.get(audioId)?.file;
	}

	lyrics(recordingId: string) {
		return [...this.songs.values()].find(({ song }) => song.recording_id === recordingId)?.lyrics;
	}

	/** Counts a download's songs */
	progress(content: Content) {
		const songs = songsOf(content).map((song) => this.songs.get(song.audio.id));
		return {
			total: songs.length,
			ready: songs.filter((song) => song?.state === 'ready').length,
			failed: songs.filter((song) => song?.state === 'failed').length,
			size: songs.reduce((sum, song) => sum + (song?.file?.size ?? 0), 0)
		};
	}

	async add(content: Content) {
		if (!this.account || !app.can('download_offline')) throw new Error('You do not have permission to download music.');
		// Browsers may otherwise delete files when space runs low. Not all of them agree to it.
		void navigator.storage.persist?.().catch(() => false);
		const { owner } = this.account;
		const id = idOf(content);
		const now = Date.now();
		const details = $state.snapshot(content) as Content;
		await db.collections.put({
			...details, key: `${owner}/${content.kind}/${id}`, owner, id, quality: this.quality, addedAt: now, checkedAt: now
		});
		await this.settle();
	}

	async remove(collection: SavedCollection) {
		await db.collections.delete(collection.key);
		await this.settle();
	}

	async setQuality(collection: SavedCollection, quality: Quality) {
		await db.collections.update(collection.key, { quality });
		await this.settle();
	}

	async retryFailed() {
		const { owner } = this.account!;
		await db.songs.where({ owner }).filter((song) => song.state === 'failed').modify({ state: 'waiting', error: undefined });
		this.wake();
	}

	/** Deletes every download of this account. */
	async clear() {
		if (!this.account) return;
		await db.collections.where({ owner: this.account.owner }).delete();
		await this.settle();
	}

	/** Takes over what the server just said about something, if it is downloaded. */
	async refresh(content: Content) {
		if (!this.account) return;
		const key = `${this.account.owner}/${content.kind}/${idOf(content)}`;
		const known = await db.collections.get(key);
		if (!known) return;
		const changed = JSON.stringify(known.details) !== JSON.stringify(content.details);
		await db.collections.update(key, { details: content.details, checkedAt: Date.now() });
		if (changed) await this.settle();
	}

	async rememberLyrics(recordingId: string, lyrics: string) {
		if (!this.account || this.lyrics(recordingId) === undefined || this.lyrics(recordingId) === lyrics) return;
		const { owner } = this.account;
		await db.songs.where({ owner }).filter(({ song }) => song.recording_id === recordingId).modify({ lyrics });
	}

	/** Playlists change often, albums rarely. */
	private async sync() {
		const { account } = this;
		if (!account || !navigator.onLine) return;
		const api = authorizedApi(account.server);
		const old = await db.collections.where({ owner: account.owner }).toArray();
		for (const { kind, id, key, checkedAt } of old) {
			if (this.stop.signal.aborted) return;
			if (kind === 'song' || (kind === 'album' && Date.now() - checkedAt < DAY)) continue;
			const params = { path: { id } };
			try {
				if (kind === 'album') await this.refresh({ kind, details: await unwrap(api.GET('/api/v1/releases/{id}', { params })) });
				else await this.refresh({ kind, details: await unwrap(api.GET('/api/v1/playlists/{id}', { params })) });
			} catch (error) {
				// Deleted, or no longer shared.
				if (!(error instanceof ApiError) || error.code !== 'not_found') throw error;
				await db.collections.delete(key);
				await this.settle();
			}
		}
	}

	/** Brings the list of songs in line with what is downloaded. */
	private async settle() {
		const { owner } = this.account!;
		const gone: SavedSong[] = [];
		await db.transaction('rw', db.collections, db.songs, db.pictures, async () => {
			gone.length = 0;
			const collections = await db.collections.where({ owner }).toArray();
			const needed = neededSongs(collections);
			for (const known of await db.songs.where({ owner }).toArray()) {
				const need = needed.get(known.audioId);
				needed.delete(known.audioId);
				if (!need) {
					gone.push(known);
					await db.songs.delete(known.key);
				} else {
					// The server may have made a smaller file since this device failed to.
					const kept = known.keepOriginal && !need.song.audio.small_size;
					// If the server only has a smaller file, whatever is here is at least as good.
					const only = need.song.audio.format === 'opus';
					const fits = known.file && (only || known.file.quality === need.wanted || (need.wanted === 'opus' && kept));
					const state = fits ? 'ready' : known.state === 'failed' ? 'failed' : 'waiting';
					await db.songs.update(known.key, { ...need, state });
				}
			}
			for (const [audioId, need] of needed) {
				await db.songs.add({ key: `${owner}/${audioId}`, owner, audioId, ...need, state: 'waiting' });
			}
			const covers = new Set(collections.flatMap(coversOf));
			await db.pictures.where({ owner }).filter(({ id }) => !covers.has(id)).delete();
		});
		for (const { audioId, file } of gone) {
			if (file) await deleteFile(owner, file.name);
			this.forgetUrl(audioId);
		}
		this.wake();
	}

	private async tidy() {
		const { owner } = this.account!;
		await navigator.locks.request('cantus-downloads', { signal: this.stop.signal }, async () => {
			const songs = await db.songs.toArray();
			const names = songs.filter((song) => song.owner === owner).flatMap((song) => song.file?.name ?? []);
			await deleteOthers(new Set(songs.map((song) => song.owner)), owner, new Set(names));
		});
	}

	/** Starts working, unless that is happening already. */
	wake() {
		clearTimeout(this.retry);
		this.again = true;
		if (this.running || !this.account) return;
		this.running = true;
		const { signal } = this.stop;
		// Several open tabs take turns.
		navigator.locks
			.request('cantus-downloads', { signal }, async () => {
				while (this.again && !signal.aborted) {
					this.again = false;
					await this.work(signal);
				}
			})
			.catch((error) => {
				if (!signal.aborted) this.problem = messageOf(error);
			})
			.finally(() => {
				this.running = false;
				this.active = undefined;
				if (this.again && this.account) this.wake();
			});
	}

	private async work(signal: AbortSignal) {
		const { owner } = this.account!;
		this.problem = '';
		if (!app.can('download_offline')) return;
		let covers = false;
		for (;;) {
			const song = await db.songs.where({ owner }).filter(({ state }) => state === 'waiting').first();
			if (!song || signal.aborted) break;
			// Converting needs no connection.
			if (song.file?.quality !== 'original' || this.fetchesSmall(song)) {
				if (!navigator.onLine) return void (this.problem = 'Waiting for a connection.');
				if (this.wifiOnly && network()?.type === 'cellular') return void (this.problem = 'Waiting for Wi-Fi.');
				// Before the songs, so that something downloaded is complete.
				if (!covers) await this.savePictures(signal);
				covers = true;
			}
			try {
				await this.process(song, signal);
			} catch (error) {
				if (signal.aborted) return;
				const name = (error as Error).name;
				if (name === 'QuotaExceededError') return void (this.problem = 'There is no space left on this device.');
				if (error instanceof Refused) await db.songs.update(song.key, { state: 'failed', error: error.message });
				else {
					this.problem = 'The connection was lost. Trying again soon.';
					this.retry = setTimeout(() => this.wake(), RETRY);
					return;
				}
			}
			this.active = undefined;
		}
		await this.savePictures(signal);
	}

	/** Whether to get the server's smaller file, rather than to make one from an original that is here already */
	private fetchesSmall({ wanted, file, song: { audio }, keepOriginal }: SavedSong) {
		if (wanted !== 'opus' || !audio.small_size) return false;
		return file?.quality !== 'original' || audio.format !== 'flac' || !this.canConvert || !!keepOriginal;
	}

	private async process(song: SavedSong, signal: AbortSignal) {
		const { server, owner } = this.account!;
		const { audioId } = song;
		this.active = { audioId, progress: 0, converting: false };
		const onprogress = (progress: number) => this.active && (this.active.progress = progress);

		const get = async (quality: Quality) => {
			const small = quality === 'opus';
			const known = small ? song.song.audio.small_size! : song.song.audio.size;
			const { body, late, type, length } = await this.fetchSong(server, audioId, small ? 'small' : 'audio', known, signal, onprogress);
			// The server may have replaced the original by its smaller file since this was saved.
			const replaced = !small && type === 'audio/ogg';
			const name = `${audioId}.${small || replaced ? 'opus' : song.song.audio.format}`;
			const expected = replaced && length ? length : known;
			const size = await writeFile(owner, name, body, late);
			if (size !== expected) {
				await deleteFile(owner, name);
				throw new Error('The song arrived incomplete.');
			}
			const file = { name, quality: replaced ? song.wanted : quality, size };
			const lyrics = await this.fetchLyrics(server, song.song.recording_id);
			return (await this.stored(song, file, { lyrics })) ? file : undefined;
		};

		if (this.fetchesSmall(song)) {
			try {
				await get('opus');
				return;
			} catch (error) {
				// It is gone, but the original may still be there.
				if (!(error instanceof Refused)) throw error;
			}
		}
		let file = song.file;
		if (file?.quality !== 'original') file = await get('original');
		if (!file) return;
		if (file.quality === song.wanted) return;

		this.active = { audioId, progress: 0, converting: true };
		let small: Blob;
		try {
			small = await convert(await readFile(owner, file.name), onprogress, signal);
		} catch (error) {
			if (signal.aborted) throw error;
			console.warn('Converting failed, so the original stays.', error);
			await db.songs.update(song.key, { state: 'ready', keepOriginal: true });
			return;
		}
		const name = `${audioId}.opus`;
		const size = await writeFile(owner, name, small.stream(), signal);
		if (await this.stored(song, { name, quality: 'opus', size })) await deleteFile(owner, file.name);
	}

	/** Notes the new file. Returns whether the song is still wanted. */
	private async stored(song: SavedSong, file: NonNullable<SavedSong['file']>, more: Partial<SavedSong> = {}) {
		const kept = await db.transaction('rw', db.songs, async () => {
			const now = await db.songs.get(song.key);
			if (!now) return false;
			const state = now.wanted === file.quality ? 'ready' : 'waiting';
			await db.songs.update(song.key, { ...more, file, state });
			return true;
		});
		if (!kept) await deleteFile(song.owner, file.name);
		else if (song.file && song.file.name !== file.name) await deleteFile(song.owner, song.file.name);
		this.forgetUrl(song.audioId);
		return kept;
	}

	private async fetchSong(
		server: SavedServer, audioId: string, kind: 'audio' | 'small', size: number, signal: AbortSignal, onprogress: (part: number) => void
	) {
		const stalled = new AbortController();
		const late = AbortSignal.any([signal, stalled.signal]);
		let timer = setTimeout(() => stalled.abort(), STALLED);
		const ask = async (renew: boolean) => {
			await media.prepare(server, renew);
			return fetch(media.url(kind, audioId), { signal: late, cache: 'no-store' });
		};
		let reply = await ask(false);
		if (reply.status === 401) reply = await ask(true);
		if (reply.status === 404) throw new Refused('This song is no longer on the server.');
		if (!reply.ok || !reply.body) throw new Error(`Error ${reply.status}`);
		let received = 0;
		const watch = new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
			transform(chunk, controller) {
				clearTimeout(timer);
				timer = setTimeout(() => stalled.abort(), STALLED);
				received += chunk.length;
				onprogress(received / size);
				controller.enqueue(chunk);
			},
			flush: () => clearTimeout(timer)
		});
		const { headers } = reply;
		return { body: reply.body.pipeThrough(watch), late, type: headers.get('content-type'), length: Number(headers.get('content-length')) };
	}

	/** Lyrics are an extra, so a failure is no reason to lose the song. */
	private async fetchLyrics(server: SavedServer, id: string) {
		const call = authorizedApi(server).GET('/api/v1/recordings/{id}/lyrics', { params: { path: { id } } });
		return unwrap(call).then(({ text }) => text, () => '');
	}

	private async savePictures(signal: AbortSignal) {
		const { server, owner } = this.account!;
		const collections = await db.collections.where({ owner }).toArray();
		for (const id of new Set(collections.flatMap(coversOf))) {
			const key = `${owner}/${id}`;
			if (signal.aborted || !navigator.onLine) return;
			if (await db.pictures.get(key)) continue;
			await media.prepare(server).catch(() => {});
			const reply = await fetch(media.url('images', id), { signal }).catch(() => undefined);
			if (reply?.ok) await db.pictures.put({ key, owner, id, blob: await reply.blob() });
		}
	}

	/** An address for the downloaded file, if there is one. */
	source(audioId: string): Promise<string | undefined> {
		const file = this.songs.get(audioId)?.file;
		if (!file || !this.account) return Promise.resolve(undefined);
		const { owner } = this.account;
		let url = this.urls.get(audioId);
		if (!url) {
			url = readFile(owner, file.name).then((data) => {
				const type = file.quality === 'opus' ? 'audio/ogg' : { flac: 'audio/flac', mp3: 'audio/mpeg', opus: 'audio/ogg' }[data.name.split('.').pop()!];
				return URL.createObjectURL(data.slice(0, data.size, type ?? 'audio/mp4'));
			});
			this.urls.set(audioId, url);
			// The browser deleted it. Fetch it again.
			url.catch(async () => {
				this.urls.delete(audioId);
				await db.songs.update(`${owner}/${audioId}`, { file: undefined, state: 'waiting' });
				this.wake();
			});
		}
		return url.catch(() => undefined);
	}

	private forgetUrl(audioId: string) {
		// Not revoked: the song may be playing. The browser frees it with the page.
		this.urls.delete(audioId);
	}
}

/** Trying again would not help. */
class Refused extends Error {}

export const downloads = new Downloads();
