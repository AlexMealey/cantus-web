import { Upload } from 'tus-js-client';
import { AlbumForm, checkArtists, TrackForm, type Api } from '../albums/form.svelte';
import { fromRelease, fromSong } from '../albums/suggest';
import { messageOf, unwrap, type Schemas } from '../api/client';
import { accessToken, authorizedApi } from '../auth/session';
import type { Account, SavedServer } from '../servers/db';
import { worthReplacing, type Audio } from '../duplicates/better';
import { listen } from '../duplicates/fingerprint';
import { lookup } from '../lookup.svelte';
import { byName, folderOf, groupIntoAlbums, type AlbumDraft, type TaggedFile, type TrackDraft } from './albums';
import { formatCredits, parseCredits } from './credits';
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
	/** The same, once that is done */
	heard?: string;
	/** Not sent before it was looked for in the library */
	held = $state(true);
	/** The same song in the library */
	known = $state.raw<Schemas['KnownSong']>();
	/** Someone says that it is not the same after all */
	different = $state(false);

	readonly file: File;
	/** Seconds, if the file says it */
	private readonly length?: number;
	private readonly audio?: Audio;

	constructor({ file, length, audio, untitled, unplaced, ...values }: TrackDraft) {
		super();
		Object.assign(this, values);
		this.file = file;
		this.length = length;
		this.audio = audio;
		this.guess = { title: untitled ? this.title : undefined, place: unplaced ? this.place : undefined };
	}

	get seconds() {
		const audio = this.result?.audio;
		return audio ? audio.duration_ms / 1000 : this.length;
	}

	/** Starts listening to it, if that has not happened yet. */
	listen() {
		return (this.fingerprint ??= listen(async () => this.file, this.seconds ?? 0));
	}

	/** Whether the library's song is used as it is, or gets this better file. Nothing for new songs. */
	get plan(): 'use' | 'replace' | undefined {
		if (!this.known || this.different) return;
		const file = this.audio ?? this.result?.audio;
		return this.known.can_replace && file && worthReplacing(file, this.known.song.audio) ? 'replace' : 'use';
	}

	async loadLyrics() {
		return this.lyrics;
	}

	async saveLyrics(text: string) {
		this.lyrics = text;
	}
}

/** Which files the server should keep */
export class Sizes {
	/** Whether the server should convert songs to Opus */
	convert = $state(true);
	/** Whether it also keeps the originals of converted songs. FLAC loses quality, and the others lost it before. */
	keepLossless = $state(true);
	keepLossy = $state(false);
}

/** The songs that the server can convert, and what that saves */
export function convertible(tracks: TrackUpload[]) {
	const songs = tracks.flatMap(({ result, plan }) => (plan !== 'use' && result?.audio && result.smaller_size ? [result] : []));
	const sum = (sizes: number[]) => sizes.reduce((total, size) => total + size, 0);
	return {
		count: songs.length,
		size: sum(songs.map((song) => song.audio!.size)),
		smaller: sum(songs.map((song) => song.smaller_size!)),
		/** New songs that would not become smaller */
		others: tracks.filter(({ result, plan }) => plan !== 'use' && result?.audio && !result.existing && !result.smaller_size).length,
		/** The formats of originals that can be deleted afterwards */
		lossless: songs.some((song) => song.original_optional && song.audio!.format === 'flac'),
		lossy: ['mp3', 'm4a'].filter((format) =>
			songs.some((song) => song.original_optional && song.audio!.format === format)
		)
	};
}

/** An album being added, or a song that stays without one */
export class AlbumUpload extends AlbumForm<TrackUpload> {
	readonly loose: boolean;
	readonly sizes: Sizes;
	/** The edition on MusicBrainz that someone chose */
	readonly edition?: string;
	/** Songs without a title or artist cannot be looked up until someone types them. */
	lookup = $state<'waiting' | 'unnamed' | 'running' | 'done'>('waiting');
	/** The same album in the library */
	known = $state.raw<Schemas['KnownAlbum']>();
	/** Someone wants an album of its own anyway */
	separate = $state(false);
	/** The last question to the library, which need not be asked twice */
	checked?: { question: string; answer: Promise<void> };

	constructor(draft: Omit<AlbumDraft, 'tracks'>, tracks: TrackUpload[], sizes = new Sizes(), edition?: string) {
		super();
		const { loose, cover, unsorted, ...values } = draft;
		Object.assign(this, values);
		this.loose = loose;
		this.sizes = sizes;
		this.edition = edition;
		this.tracks = tracks;
		if (unsorted) this.guessedKind = this.kind;
		this.fromFiles = new Set(this.unknownNames(false));
		if (cover) void this.setCover(cover).catch(() => {}); // A broken picture inside a file is not worth an error.
	}

	get ready() {
		return this.tracks.length > 0 && this.tracks.every((track) => track.state === 'ready' || (track.plan === 'use' && !track.held));
	}

	/** The album in the library that the songs are added to */
	get target() {
		return !this.loose && !this.separate && this.known?.can_edit ? this.known : undefined;
	}

	/** What happens to a song that the library has. A FLAC that is not kept would only become the same smaller file again. */
	outcome(track: TrackUpload) {
		const dropped = track.result?.audio?.format === 'flac' && this.sizes.convert && !this.sizes.keepLossless;
		return track.plan === 'replace' && dropped ? 'use' : track.plan;
	}

	/** Songs that the library or the album there does not have yet */
	get additions() {
		return this.tracks.filter((track) => !(track.plan && (this.loose || (this.target && track.known!.on_album))));
	}

	get replacements() {
		return this.tracks.filter((track) => this.outcome(track) === 'replace');
	}

	/** Everything is in the library, and no worse than this. */
	get complete() {
		return !!(this.loose || this.target) && this.ready && !this.additions.length && !this.replacements.length;
	}

	/** What to ask the library about */
	question() {
		return {
			title: this.title,
			artists: parseCredits(this.artists).artists,
			kind: this.kind,
			loose: this.loose,
			tracks: this.tracks.map((track) => {
				const { artists, guests } = this.creditsOf(track);
				return {
					title: track.title,
					artists: [...artists, ...guests],
					duration_ms: track.seconds ? Math.round(track.seconds * 1000) : null
				};
			})
		};
	}

	/** Title and first artist to look for */
	get query() {
		const [first] = this.tracks;
		const artists = this.loose || !this.artists.trim() ? this.creditsOf(first).artists : parseCredits(this.artists).artists;
		return { title: (this.loose ? first.title : this.title).trim(), artist: artists[0] ?? '' };
	}

	/** Lengths tell apart versions of a song, so all of them must be known. */
	get measured() {
		return this.tracks.every((track) => track.seconds || track.state === 'failed');
	}

	/** An album that this song is on, for songs without one */
	get elsewhere() {
		return this.loose ? this.found?.place : undefined;
	}

	/** Asks MusicBrainz about it. */
	async look(api: Api) {
		const lengths = this.tracks.map(({ seconds }) => (seconds ? Math.round(seconds * 1000) : null));
		if (this.edition) {
			const params = { path: { id: this.edition } };
			const release = await unwrap(api.GET('/api/v1/lookup/releases/{id}', { params }));
			this.suggested = release.tags;
			return this.compare(fromRelease(release), true, api);
		}
		if (this.loose) {
			const query = { ...this.query, duration_ms: lengths[0] ?? undefined };
			const { confident, song } = await unwrap(api.GET('/api/v1/lookup/match-song', { params: { query } }));
			return song && this.compare(fromSong(song), confident, api);
		}
		const body = { ...this.query, durations_ms: lengths };
		const { confident, release } = await unwrap(api.POST('/api/v1/lookup/match-release', { body }));
		if (!release) return;
		this.suggested = release.tags;
		return this.compare(fromRelease(release), confident, api);
	}

	/** Takes over a song from another form, with its cover if this has none. */
	take(form: AlbumUpload) {
		this.tracks.push(...form.tracks);
		this.fromFiles = new Set([...this.fromFiles, ...form.fromFiles]);
		this.adoptCover(form);
		if (!this.year) this.year = form.year;
	}

	publish(server: SavedServer) {
		return this.saving(async () => {
			const api = authorizedApi(server);
			const info = await this.info(api);
			const tracks = [];
			for (const track of this.tracks) {
				const outcome = this.outcome(track);
				const entry = {
					upload_id: outcome === 'use' ? null : track.result!.id,
					recording_id: outcome ? track.known!.song.recording_id : null,
					...this.entry(track),
					lyrics: track.lyrics || null
				};
				if (this.loose) entry.disc = entry.number = 1;
				// Songs that this device cannot listen to can be compared later, on another one.
				const fingerprint = (await track.fingerprint?.catch(() => '')) || null;
				tracks.push({ ...entry, fingerprint });
			}
			const { convert, keepLossless, keepLossy } = this.sizes;
			const sizes = { make_smaller: convert, keep_lossless: keepLossless, keep_lossy: keepLossy };
			const own = this.loose ? { loose: true, title: tracks[0].title, artists: tracks[0].artists } : {};
			const body = { ...info, ...own, tracks, ...sizes, release_id: this.target?.id ?? null };
			const published = await unwrap(api.POST('/api/v1/releases', { body }));
			// Sent before it turned out that the library has them
			for (const track of this.tracks) if (this.outcome(track) === 'use') void track.transfer?.abort(true).catch(() => {});
			return published;
		});
	}
}

/** Everything being added. It lives outside the page, so uploads continue while browsing. */
class Uploads {
	albums = $state<AlbumUpload[]>([]);
	reading = $state(0);
	skipped = $state(0);
	/** Why looking things up stopped */
	problem = $state('');
	/** For all songs without an album */
	looseSizes = new Sizes();
	private looking = false;
	/** Counts how often the library has changed */
	private edition = 0;
	private owner?: { server: SavedServer; user: Account };

	get loose() {
		return this.albums.filter((album) => album.loose);
	}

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
		const added = groupIntoAlbums(tagged).map(({ tracks, ...draft }) =>
			new AlbumUpload(draft, tracks.map((track) => new TrackUpload(track)), draft.loose ? this.looseSizes : undefined)
		);
		this.albums.push(...added);
		await this.checkNames();
		// Songs are sent as soon as it is clear that the library does not have them.
		for (const album of this.albums) void this.checkLibrary(album);
		// This is only a help, so nothing waits for it.
		await lookup.check().catch(() => {});
		this.lookAgain();
	}

	/** Compares the artists with the library, again after that has changed. */
	async checkNames(again = false) {
		if (this.owner) await checkArtists(this.albums, authorizedApi(this.owner.server), again).catch(() => {});
	}

	/** Finds out which songs of a form the library has, unless that is known already. */
	private checkLibrary(album: AlbumUpload): Promise<void> {
		if (!this.owner) return Promise.resolve();
		const question = JSON.stringify([this.edition, album.question()]);
		if (album.checked?.question !== question) {
			const checked = { question, answer: Promise.resolve() };
			album.checked = checked;
			checked.answer = this.compareWithLibrary(album, () => album.checked === checked).catch(() => {
				if (album.checked !== checked) return;
				// Not worth stopping for. The server still recognises identical files.
				album.checked = undefined;
				for (const track of album.tracks) track.held = false;
				this.startNext();
			});
		}
		return album.checked!.answer;
	}

	private async compareWithLibrary(album: AlbumUpload, current: () => boolean) {
		const api = authorizedApi(this.owner!.server);
		const tracks = [...album.tracks];
		const ask = () => {
			const body = album.question();
			const heard = body.tracks.map((track, index) => ({ ...track, fingerprint: tracks[index].heard || null }));
			return unwrap(api.POST('/api/v1/library/match', { body: { ...body, tracks: heard } }));
		};
		let found = await ask();
		if (!current()) return;
		for (const [index, track] of tracks.entries()) {
			if (found.tracks[index]) continue;
			track.known = undefined;
			track.held = false;
		}
		this.startNext();
		// Names and lengths can agree by chance, so this device listens to those songs.
		const unheard = tracks.filter((track, index) => found.tracks[index] && track.heard === undefined);
		for (const track of unheard) {
			track.heard = await track.listen().catch(() => '');
			if (!current()) return;
		}
		if (unheard.length) found = await ask();
		if (!current()) return;
		album.known = found.album ?? undefined;
		for (const [index, track] of tracks.entries()) {
			track.known = found.tracks[index] ?? undefined;
			track.held = false;
			if (track.plan === 'use' && track.state === 'sending') this.stop(track);
		}
		this.startNext();
	}

	/** Takes back an upload that is not needed. */
	private stop(track: TrackUpload) {
		void track.transfer?.abort(true).catch(() => {});
		track.transfer = undefined;
		track.state = 'waiting';
		track.progress = 0;
	}

	/** Someone says whether a song is the one in the library. */
	setDifferent(track: TrackUpload, different: boolean) {
		track.different = different;
		if (track.plan === 'use' && track.state === 'sending') this.stop(track);
		this.startNext();
	}

	/** Asks MusicBrainz about one album or song after another, because it allows few questions. */
	private async lookNext() {
		if (this.looking || this.problem || !lookup.enabled || !this.owner) return;
		const { server, user } = this.owner;
		this.looking = true;
		for (;;) {
			const album = this.albums.find((form) => form.lookup === 'waiting' && form.measured && !form.busy);
			if (!album || this.owner?.user.id !== user.id) break;
			const { title, artist } = album.query;
			if (!album.edition && !(title && artist)) {
				album.lookup = 'unnamed';
				continue;
			}
			album.lookup = 'running';
			try {
				await album.look(authorizedApi(server));
				album.lookup = 'done';
				void this.checkLibrary(album);
			} catch (error) {
				album.lookup = 'waiting';
				this.problem = messageOf(error);
			}
			// Removed or added to the library in the meantime
			if (!this.albums.includes(album)) album.discard();
			if (this.problem) break;
		}
		this.looking = false;
	}

	/** Albums and songs that MusicBrainz is still to be asked about */
	get toLookUp() {
		return lookup.enabled ? this.albums.filter((form) => form.lookup === 'waiting' || form.lookup === 'running').length : 0;
	}

	lookAgain() {
		this.problem = '';
		void this.lookNext();
	}

	/** Someone has typed a title or artist. */
	async edited(album: AlbumUpload) {
		await this.checkNames();
		if (this.albums.includes(album)) void this.checkLibrary(album);
		if (album.lookup === 'unnamed') album.lookup = 'waiting';
		void this.lookNext();
	}

	/** Folders with several songs that name no album, which may still be one */
	get folders() {
		const folders = new Map<string, AlbumUpload[]>();
		for (const form of this.loose) {
			const folder = folderOf(form.tracks[0].file);
			folders.set(folder, [...(folders.get(folder) ?? []), form]);
		}
		return [...folders].map(([path, forms]) => ({ name: path.split('/').pop()!, forms }));
	}

	/** Turns songs without an album into one. */
	makeAlbum(forms: AlbumUpload[], name = '') {
		const sorted = [...forms].sort((a, b) => {
			const [x, y] = [a.tracks[0], b.tracks[0]];
			const number = (track: TrackUpload) => (track.guess.place ? 1e6 : track.number);
			return x.disc - y.disc || number(x) - number(y) || byName.compare(x.file.name, y.file.name);
		});
		const artists = formatCredits({ artists: sorted.flatMap((form) => form.creditsOf(form.tracks[0]).artists), guests: [] });
		const one = forms.length === 1;
		const draft = {
			loose: false, title: name || (one ? forms[0].tracks[0].title : ''), year: '', unsorted: true,
			artists: formatCredits(parseCredits(artists)), kind: one ? ('single' as const) : ('album' as const)
		};
		const album = new AlbumUpload(draft, []);
		this.move(sorted, album);
		album.renumber();
		for (const track of album.tracks) track.guess = { ...track.guess, place: track.place };
	}

	/** Puts a song on the album that MusicBrainz knows it from, together with others from there. */
	putOnAlbum(form: AlbumUpload) {
		const place = form.elsewhere!;
		const { id, title, kind } = place;
		const known = this.albums.find((album) => album.edition === id);
		const artists = formatCredits({ artists: place.artists, guests: [] });
		const album = known ?? new AlbumUpload({ loose: false, title, artists, kind, year: '', unsorted: false }, [], undefined, id);
		const next = Math.max(0, ...album.tracks.filter((track) => track.disc === place.disc).map((track) => track.number)) + 1;
		Object.assign(form.tracks[0], { disc: place.disc, number: place.number ?? next });
		this.move([form], album);
		album.tracks.sort((a, b) => a.disc - b.disc || a.number - b.number);
	}

	/** Moves songs to an album form. Their uploads go on. */
	private move(forms: AlbumUpload[], album: AlbumUpload) {
		if (!this.albums.includes(album)) this.albums.unshift(album);
		for (const form of forms) {
			album.take(form);
			form.discard();
		}
		this.albums = this.albums.filter((other) => !forms.includes(other));
		void this.checkNames().then(() => {
			void this.checkLibrary(album);
			void this.lookNext();
		});
	}

	private startNext() {
		const tracks = this.albums.flatMap((album) => album.tracks);
		let free = PARALLEL - tracks.filter((track) => track.state === 'sending').length;
		for (const track of tracks) {
			if (free <= 0) return;
			if (track.state !== 'waiting' || track.held || track.plan === 'use') continue;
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
			if (audio && !existing) void track.listen();
		} catch (error) {
			track.state = 'failed';
			track.error = explain(error);
		}
		this.startNext();
		// Its length is known now.
		const album = this.albums.find(({ tracks }) => tracks.includes(track));
		if (album) void this.checkLibrary(album);
		void this.lookNext();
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
		album.discard();
		this.albums = this.albums.filter((other) => other !== album);
		this.startNext();
	}

	/** Returns the new album. */
	async publish(album: AlbumUpload) {
		// Suggestions can have changed titles since the last time.
		await this.checkLibrary(album);
		if (!album.ready) {
			album.error = 'Some songs still have to be uploaded.';
			return;
		}
		const published = await album.publish(this.owner!.server);
		if (published) {
			album.discard();
			this.albums = this.albums.filter((other) => other !== album);
			this.edition++;
			// The same songs can be in another form, such as a single next to its album.
			void this.checkNames(true).then(() => this.albums.forEach((other) => void this.checkLibrary(other)));
		}
		void this.lookNext();
		return published;
	}

	/** Forgets everything after signing out. The server keeps partial uploads for a week. */
	reset() {
		this.owner = undefined;
		for (const album of this.albums) {
			for (const track of album.tracks) void track.transfer?.abort().catch(() => {});
			album.discard();
		}
		this.albums = [];
		this.problem = '';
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
