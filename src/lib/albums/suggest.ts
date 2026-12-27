import type { Schemas } from '../api/client';
import { formatCredits, renamed, type Credits } from '../upload/credits';

/** What MusicBrainz says about an album, or about a song without one. */
export type Found = {
	/** Not for songs without an album */
	title?: string;
	artists?: string[];
	kind?: Schemas['ReleaseKind'];
	year?: number | null;
	cover?: Schemas['CoverSource'] | null;
	tracks: Pick<Schemas['FoundTrack'], 'title' | 'artists' | 'guests' | 'disc' | 'number'>[];
	/** An album that a song without one is on */
	place?: Schemas['FoundPlace'] | null;
};

/** A value that someone can take over with one click */
export type Hint = {
	from: 'library' | 'musicbrainz';
	field: 'title' | 'artists' | 'year' | 'type' | 'place';
	value: string;
	/** The name that it replaces */
	instead?: string;
	apply: () => void;
};

export const fromRelease = (release: Schemas['FoundReleaseDetails']): Found => ({
	...release,
	cover: { id: release.id, group_id: release.group_id }
});

export const fromSong = ({ title, artists, guests, year, cover, album }: Schemas['FoundSong']): Found => ({
	year, cover, place: album, tracks: [{ title, artists, guests, disc: 1, number: 1 }]
});

const simple = (text: string) =>
	text.normalize('NFKC').replace(/[‘’‛′`´]/g, "'").replace(/[“”„″]/g, '"').replace(/[‐‑‒–—−]/g, '-').replace(/\s+/g, ' ').trim();

/** MusicBrainz uses typographic quotes and dashes, which are not worth a suggestion. */
export const sameText = (a: string, b: string) => simple(a) === simple(b);

/** Capital letters make no difference for artists. */
export const sameCredits = (a: Credits, b: Credits) =>
	simple(formatCredits(a)).toLowerCase() === simple(formatCredits(b)).toLowerCase();

/** Whether a suggestion from the library leads to the same artists already. */
export const agrees = (mine: Credits, found: Credits, names: Map<string, string[][]>) =>
	sameCredits(renamed(mine, new Map([...names].map(([name, [best]]) => [name, best]))), found);
