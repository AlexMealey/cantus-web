import { messageOf, unwrap, type Schemas } from '../api/client';
import { authorizedApi } from '../auth/session';
import { kinds } from '../format';
import { media } from '../media.svelte';
import type { SavedServer } from '../servers/db';
import { cleanTags, type NewTag } from '../tags';
import type { Kind } from '../upload/albums';
import { confirmedSplit, formatCredits, parseCredits, renamed } from '../upload/credits';
import { prepareCover } from '../upload/files';
import { matchTracks } from './match';
import { agrees, sameCredits, sameText, type Found, type Hint } from './suggest';

export type Api = ReturnType<typeof authorizedApi>;

/** A song in an album form. */
export abstract class TrackForm {
	title = $state('');
	artists = $state('');
	disc = $state(1);
	number = $state(1);
	tags = $state.raw<NewTag[]>([]);
	/** What had to be guessed about it. Better values may replace these unless someone changed them. */
	guess: { title?: string; place?: string } = {};

	/** Where it is on the album */
	get place() {
		return `${this.disc}/${this.number}`;
	}

	/** Known once the server has read the file */
	abstract readonly seconds: number | undefined;
	abstract loadLyrics(): Promise<string>;
	abstract saveLyrics(text: string): Promise<void>;
}

export const creditsFrom = (artists: Schemas['ArtistRef'][]) =>
	formatCredits({
		artists: artists.filter(({ guest }) => !guest).map(({ name }) => name),
		guests: artists.filter(({ guest }) => guest).map(({ name }) => name)
	});

/** At most this many go into one question to the server. */
const MAX_NAMES = 500;

/** Asks the server whether names in these forms mean artists that it knows under other names. */
export async function checkArtists(forms: AlbumForm[], api: Api, again = false) {
	const all = [...new Set(forms.flatMap((form) => form.unknownNames(again)))];
	for (let i = 0; i < all.length; i += MAX_NAMES) {
		const names = all.slice(i, i + MAX_NAMES);
		const matches = await unwrap(api.POST('/api/v1/artists/match', { body: { names } }));
		for (const form of forms) form.learn(names, matches);
	}
}

/** Uploads a cover and returns its ID. */
export async function storePicture(api: Api, picture: Blob) {
	const image = api.POST('/api/v1/images', {
		body: picture as never,
		bodySerializer: (body) => body,
		headers: { 'Content-Type': picture.type }
	});
	return (await unwrap(image)).id;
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
	/** What was filled in without asking */
	filled = $state.raw<{ words: string[]; undo: () => void }>();
	/** A smaller copy of the cover on MusicBrainz */
	preview = $state('');
	protected found = $state.raw<Found>();
	protected guessedKind?: Kind;
	/** Names that came from files. Joint ones may be split without asking. */
	protected fromFiles = new Set<string>();
	/** What the library suggests in place of a name, best first */
	private meanings = $state.raw(new Map<string, string[][]>());
	private asked = new Set<string>();
	private ignored = new Set<string>();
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

	/** Takes over all details from MusicBrainz. Returns how many songs are not on that album. */
	fill(found: Schemas['FoundReleaseDetails']): number {
		this.title = found.title;
		this.artists = formatCredits({ artists: found.artists, guests: [] });
		this.kind = found.kind;
		this.suggested = found.tags;
		if (found.year) this.year = String(found.year);
		const matches = matchTracks(this.tracks, found.tracks);
		for (const [index, match] of matches.entries()) {
			if (!match) continue;
			const { title, disc, number } = match;
			Object.assign(this.tracks[index], { title, artists: formatCredits(match), disc, number });
		}
		this.dropFound();
		return matches.filter((match) => !match).length;
	}

	// --- Artists

	/** Everyone that a song is by. Songs without artists have those of the album. */
	creditsOf(track: T) {
		return parseCredits(track.artists || this.artists);
	}

	/** Every name in this form, with the song under which to talk about it. Names of the album have none. */
	private readonly names = $derived.by(() => {
		const names = new Map<string, T | undefined>();
		const add = (text: string, track?: T) => {
			const { artists, guests } = parseCredits(text);
			for (const name of [...artists, ...guests]) if (!names.has(name)) names.set(name, track);
		};
		add(this.artists);
		for (const track of this.tracks) add(track.artists, track);
		return names;
	});

	unknownNames(again: boolean) {
		if (again) this.asked.clear();
		return [...this.names.keys()].filter((name) => !this.asked.has(name));
	}

	learn(names: string[], matches: Schemas['ArtistMatch'][]) {
		const meanings = new Map(this.meanings);
		const splits = new Map<string, string[]>();
		for (const name of names) {
			this.asked.add(name);
			meanings.delete(name);
		}
		for (const { name, split, suggestions } of matches) {
			if (split && this.fromFiles.has(name)) splits.set(name, split);
			else meanings.set(name, split ? [split, ...suggestions] : suggestions);
		}
		this.meanings = meanings;
		this.replaceArtists(splits);
	}

	/** Changes names everywhere in this form. */
	private replaceArtists(names: Map<string, string[]>) {
		const change = (text: string) => {
			const credits = parseCredits(text);
			// Texts without these names stay exactly as they were typed.
			return [...credits.artists, ...credits.guests].some((name) => names.has(name)) ? formatCredits(renamed(credits, names)) : text;
		};
		this.artists = change(this.artists);
		for (const track of this.tracks) track.artists = change(track.artists);
		// Whoever types a joint name again means it.
		for (const name of names.keys()) this.fromFiles.delete(name);
	}

	// --- Suggestions

	private readonly matches = $derived(this.found ? matchTracks(this.tracks, this.found.tracks) : []);

	private nameHints(track?: T): Hint[] {
		return [...this.names].flatMap(([name, home]) => {
			if (home !== track || this.ignored.has(name)) return [];
			return (this.meanings.get(name) ?? []).slice(0, 3).map((artists) => ({
				from: 'library' as const,
				field: 'artists' as const,
				value: formatCredits({ artists, guests: [] }),
				instead: name,
				apply: () => this.replaceArtists(new Map([[name, artists]]))
			}));
		});
	}

	private hint(field: Hint['field'], value: string, apply: () => void): Hint {
		return { from: 'musicbrainz', field, value, apply };
	}

	/** Suggestions for the album itself, those from the library first */
	readonly hints = $derived.by((): Hint[] => {
		const hints = this.nameHints();
		const { title, artists, kind, year } = this.found ?? {};
		if (artists?.length) {
			const [mine, theirs] = [parseCredits(this.artists), { artists, guests: [] }];
			if (!sameCredits({ ...mine, guests: [] }, theirs) && !agrees(mine, theirs, this.meanings)) {
				hints.push(this.hint('artists', formatCredits(theirs), () => (this.artists = formatCredits(theirs))));
			}
		}
		if (title && !sameText(title, this.title)) hints.push(this.hint('title', title, () => (this.title = title)));
		if (kind && kind !== this.kind) hints.push(this.hint('type', kinds[kind], () => (this.kind = kind)));
		if (year && String(year) !== this.year) hints.push(this.hint('year', String(year), () => (this.year = String(year))));
		return hints;
	});

	trackHints(track: T): Hint[] {
		const hints = this.nameHints(track);
		const match = this.matches[this.tracks.indexOf(track)];
		if (!match) return hints;
		const { title, disc, number } = match;
		if (!sameText(title, track.title)) hints.push(this.hint('title', title, () => (track.title = title)));
		const mine = this.creditsOf(track);
		if (match.artists.length && !sameCredits(mine, match) && !agrees(mine, match, this.meanings)) {
			hints.push(this.hint('artists', formatCredits(match), () => (track.artists = formatCredits(match))));
		}
		if (this.found!.title && track.place !== `${disc}/${number}`) {
			hints.push(this.hint('place', `disc ${disc}, track ${number}`, () => Object.assign(track, { disc, number })));
		}
		return hints;
	}

	private get online() {
		return [...this.hints, ...this.tracks.flatMap((track) => this.trackHints(track))].filter(({ from }) => from === 'musicbrainz');
	}

	/** How many values MusicBrainz has that differ from these */
	get differences() {
		return this.online.length;
	}

	useAll() {
		for (const { apply } of this.online) apply();
	}

	ignoreHints() {
		for (const name of this.names.keys()) if (this.meanings.has(name)) this.ignored.add(name);
		this.meanings = new Map([...this.meanings].filter(([name]) => !this.ignored.has(name)));
		this.dropFound();
	}

	private dropFound() {
		this.found = undefined;
		this.clearPreview();
	}

	/** Compares this form with what was found, and fills in what the files did not say if it is certainly the same. */
	protected async compare(found: Found, confident: boolean, api: Api) {
		this.found = found;
		const listed = [found, ...found.tracks].flatMap((item) => [...(item.artists ?? []), ...('guests' in item ? item.guests : [])]);
		const splits = [...this.fromFiles].flatMap((name) => {
			const split = this.names.has(name) && confirmedSplit(name, listed);
			return split ? [[name, split] as const] : [];
		});
		this.replaceArtists(new Map(splits));
		if (confident) this.fillGaps(found);
		if (!found.cover) return;
		if (confident && !this.coverUrl) await this.takeCover(api, true).catch(() => {});
		else await this.loadPreview(found.cover, api);
	}

	private fillGaps(found: Found) {
		if (found.year && !this.year) this.set('year', () => this.year, (year) => (this.year = year), String(found.year));
		if (found.kind && found.kind !== this.kind && this.kind === this.guessedKind) {
			this.set('type', () => this.kind, (kind) => (this.kind = kind), found.kind);
		}
		for (const [index, match] of matchTracks(this.tracks, found.tracks).entries()) {
			const track = this.tracks[index];
			if (!match) continue;
			if (track.title === track.guess.title && !sameText(track.title, match.title)) {
				this.set('song titles', () => track.title, (title) => (track.title = title), match.title);
			}
			const place = `${match.disc}/${match.number}`;
			if (found.title && track.place === track.guess.place && track.place !== place) {
				const move = (to: string) => ([track.disc, track.number] = to.split('/').map(Number));
				this.set('song numbers', () => track.place, move, place);
			}
			if (!track.artists && !sameCredits(this.creditsOf(track), match)) {
				this.set('song artists', () => track.artists, (artists) => (track.artists = artists), formatCredits(match));
			}
		}
	}

	/** Fills in one value and remembers how to take that back. Later changes by a person stay. */
	private set<V>(word: string, get: () => V, put: (value: V) => void, value: V) {
		const [before, earlier] = [get(), this.filled];
		put(value);
		this.filled = {
			words: [...new Set([...(earlier?.words ?? []), word])],
			undo: () => {
				if (get() === value) put(before);
				earlier?.undo();
				this.filled = undefined;
			}
		};
	}

	/** Uses the cover from MusicBrainz. */
	async takeCover(api: Api, unasked = false) {
		const cover = this.found?.cover;
		if (!cover) return;
		const params = { path: { id: cover.id }, query: { group: cover.group_id ?? undefined } };
		const { id } = await unwrap(api.POST('/api/v1/lookup/releases/{id}/cover', { params }));
		if (!unasked) this.useStoredCover(id);
		// Someone may have chosen one in the meantime.
		else if (!this.coverUrl) this.set('cover', () => this.storedCover, (value) => this.useStoredCover(value), id);
		this.clearPreview();
	}

	private async loadPreview({ id, group_id }: Schemas['CoverSource'], api: Api) {
		const params = { path: { id }, query: { group: group_id ?? undefined } };
		const { data } = await api.GET('/api/v1/lookup/releases/{id}/cover', { params, parseAs: 'blob' });
		if (!data || this.found?.cover?.id !== id) return;
		this.clearPreview();
		this.preview = URL.createObjectURL(data as Blob);
	}

	private clearPreview() {
		if (this.preview) URL.revokeObjectURL(this.preview);
		this.preview = '';
	}

	/** Frees its pictures. */
	discard() {
		this.clearCover();
		this.dropFound();
	}

	/** Moves the cover of another form here. */
	protected adoptCover(from: AlbumForm) {
		if (this.coverUrl || !from.coverUrl) return;
		[this.picture, this.pictureUrl, this.storedCover] = [from.picture, from.pictureUrl, from.storedCover];
		from.picture = undefined;
		from.pictureUrl = '';
		from.storedCover = null;
	}

	/** Uploads the cover if needed and returns what the server wants to know about the album. */
	protected async info(api: Api) {
		if (this.picture) {
			this.useStoredCover(await storePicture(api, this.picture));
		}
		return {
			title: this.title,
			kind: this.kind,
			year: this.year ? Number(this.year) : null,
			artists: parseCredits(this.artists).artists,
			cover_id: this.storedCover
		};
	}

	protected entry(track: T) {
		const { disc, number, title, tags } = track;
		return { disc, number, title, ...this.creditsOf(track), tags };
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
		this.artists = creditsFrom(track.artists);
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
		this.artists = creditsFrom(release.artists);
		this.year = release.year ? String(release.year) : '';
		this.kind = release.kind;
		this.useStoredCover(release.cover_id);
		this.tracks = tracks.map((track) => new SavedTrack(this.api, track));
	}

	save() {
		return this.saving(async () => {
			const tracks = this.tracks.map((track) => ({ id: track.track.id, ...this.entry(track) }));
			const body = { ...(await this.info(this.api)), tracks };
			return unwrap(this.api.PUT('/api/v1/releases/{id}', { params: { path: { id: this.id } }, body }));
		});
	}
}
