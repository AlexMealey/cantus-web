import { messageOf, unwrap, type Schemas } from '../api/client';
import { authorizedApi } from '../auth/session';
import { media } from '../media.svelte';
import type { SavedServer } from '../servers/db';
import { cleanTags, type NewTag } from '../tags';
import { joinArtists, splitArtists, type Kind } from '../upload/albums';
import { prepareCover } from '../upload/files';
import { matchTracks } from './match';

type Api = ReturnType<typeof authorizedApi>;

/** A song in an album form. */
export abstract class TrackForm {
	title = $state('');
	artists = $state('');
	disc = $state(1);
	number = $state(1);
	tags = $state.raw<NewTag[]>([]);

	/** Known once the server has read the file */
	abstract readonly seconds: number | undefined;
	abstract loadLyrics(): Promise<string>;
	abstract saveLyrics(text: string): Promise<void>;
}

/** What the forms for new and existing albums share. */
export class AlbumForm<T extends TrackForm = TrackForm> {
	title = $state('');
	artists = $state('');
	year = $state('');
	kind = $state<Kind>('album');
	tracks = $state<T[]>([]);
	/** Found online, for someone to accept */
	suggested = $state.raw<Schemas['FoundTag'][]>([]);
	busy = $state(false);
	error = $state('');
	/** A picture that is not on the server yet */
	private picture = $state.raw<Blob>();
	private pictureUrl = $state('');
	private storedCover = $state<string | null>(null);

	get coverUrl() {
		return this.pictureUrl || (this.storedCover ? media.url('images', this.storedCover) : '');
	}

	async setCover(picture: Blob) {
		const cover = await prepareCover(picture);
		this.clearCover();
		this.picture = cover;
		this.pictureUrl = URL.createObjectURL(cover);
	}

	useStoredCover(id: string | null | undefined) {
		this.clearCover();
		this.storedCover = id ?? null;
	}

	clearCover() {
		if (this.pictureUrl) URL.revokeObjectURL(this.pictureUrl);
		this.picture = undefined;
		this.pictureUrl = '';
		this.storedCover = null;
	}

	/** Numbers the songs from 1 on each disc, in the order shown. */
	renumber() {
		const next = new Map<number, number>();
		for (const track of this.tracks) {
			track.number = (next.get(track.disc) ?? 0) + 1;
			next.set(track.disc, track.number);
		}
	}

	/** Takes over details from MusicBrainz. Returns how many songs are not on that album. */
	fill(found: Schemas['FoundReleaseDetails']): number {
		this.title = found.title;
		this.artists = joinArtists(found.artists);
		this.kind = found.kind;
		this.suggested = found.tags;
		if (found.year) this.year = String(found.year);
		const matches = matchTracks(this.tracks, found.tracks);
		for (const [index, match] of matches.entries()) {
			if (!match) continue;
			const { title, artists, disc, number } = match;
			Object.assign(this.tracks[index], { title, artists: joinArtists(artists), disc, number });
		}
		return matches.filter((match) => !match).length;
	}

	/** Uploads the cover if needed and returns what the server wants to know about the album. */
	protected async info(api: Api) {
		if (this.picture) {
			const image = api.POST('/api/v1/images', {
				body: this.picture as never,
				bodySerializer: (body) => body,
				headers: { 'Content-Type': 'image/jpeg' }
			});
			this.useStoredCover((await unwrap(image)).id);
		}
		return {
			title: this.title,
			kind: this.kind,
			year: this.year ? Number(this.year) : null,
			artists: splitArtists(this.artists),
			cover_id: this.storedCover
		};
	}

	protected place(track: T) {
		const { disc, number, title } = track;
		return { disc, number, title, artists: splitArtists(track.artists || this.artists), tags: track.tags };
	}

	protected async saving<R>(work: () => Promise<R>): Promise<R | undefined> {
		this.busy = true;
		this.error = '';
		try {
			return await work();
		} catch (error) {
			this.error = messageOf(error);
		} finally {
			this.busy = false;
		}
	}
}

class SavedTrack extends TrackForm {
	readonly seconds: number;

	constructor(
		private readonly api: Api,
		readonly track: Schemas['Track']
	) {
		super();
		this.title = track.title;
		this.artists = joinArtists(track.artists.map((artist) => artist.name));
		this.disc = track.disc;
		this.number = track.number;
		this.tags = cleanTags(track.tags);
		this.seconds = track.audio.duration_ms / 1000;
	}

	private get path() {
		return { params: { path: { id: this.track.recording_id } } };
	}

	async loadLyrics() {
		return (await unwrap(this.api.GET('/api/v1/recordings/{id}/lyrics', this.path))).text;
	}

	async saveLyrics(text: string) {
		await unwrap(this.api.PUT('/api/v1/recordings/{id}/lyrics', { ...this.path, body: { text } }));
	}
}

/** An album that is being corrected. */
export class SavedAlbum extends AlbumForm<SavedTrack> {
	private readonly api: Api;
	private readonly id: string;

	constructor(server: SavedServer, { release, tracks }: Schemas['ReleaseDetails']) {
		super();
		this.api = authorizedApi(server);
		this.id = release.id;
		this.title = release.title;
		this.artists = joinArtists(release.artists.map((artist) => artist.name));
		this.year = release.year ? String(release.year) : '';
		this.kind = release.kind;
		this.useStoredCover(release.cover_id);
		this.tracks = tracks.map((track) => new SavedTrack(this.api, track));
	}

	save() {
		return this.saving(async () => {
			const tracks = this.tracks.map((track) => ({ id: track.track.id, ...this.place(track) }));
			const body = { ...(await this.info(this.api)), tracks };
			return unwrap(this.api.PUT('/api/v1/releases/{id}', { params: { path: { id: this.id } }, body }));
		});
	}
}
