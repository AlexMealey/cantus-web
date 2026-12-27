import type { Audio } from '../duplicates/better';
import { cleanTags, type NewTag } from '../tags';
import { creditsOf, formatCredits, splitTitle } from './credits';

/** What a file's tags say. Everything can be missing. */
export type Tags = {
	title?: string;
	artists: string[];
	album?: string;
	albumArtists: string[];
	year?: number;
	disc?: number;
	number?: number;
	compilation?: boolean;
	cover?: Blob;
	lyrics?: string;
	genres?: string[];
	moods?: string[];
	/** Seconds */
	length?: number;
	audio?: Audio;
};
export type TaggedFile = { file: File; tags: Tags };
export type Kind = 'album' | 'ep' | 'single' | 'compilation';
export type TrackDraft = {
	file: File;
	title: string;
	/** The title is only the file's name. */
	untitled: boolean;
	artists: string;
	disc: number;
	number: number;
	/** The file does not say where on the album it belongs. */
	unplaced: boolean;
	lyrics: string;
	tags: NewTag[];
	length?: number;
	audio?: Audio;
};
export type AlbumDraft = {
	/** A song without an album, which stays on its own */
	loose: boolean;
	title: string;
	artists: string;
	year: string;
	kind: Kind;
	/** The kind is only a guess from the number of songs. */
	unsorted: boolean;
	cover?: Blob;
	tracks: TrackDraft[];
};

export const folderOf = (file: File) => file.webkitRelativePath.split('/').slice(0, -1).join('/');
const same = (names: string[]) => names.join('\n').toLowerCase();
export const byName = new Intl.Collator(undefined, { numeric: true });

/** "03 - Song.flac" becomes "Song". */
const titleFromName = (name: string) =>
	name.replace(/\.[^.]+$/, '').replace(/^\d{1,3}(\s*[-._]\s*|\s+)(?=\S)/, '').trim() || name;

/** Sorts files into albums by their tags. A file that names no album stays on its own, whatever folder it is in. */
export function groupIntoAlbums(files: TaggedFile[]): AlbumDraft[] {
	const groups = new Map<unknown, TaggedFile[]>();
	for (const item of files) {
		const { album, albumArtists } = item.tags;
		// Discs of one album are often in separate folders, so tags win over folders.
		const key = album?.trim() ? `${album.toLowerCase()}\n${same(creditsOf(albumArtists).artists) || folderOf(item.file)}` : item;
		groups.set(key, [...(groups.get(key) ?? []), item]);
	}
	return [...groups.values()].map(toDraft);
}

function toDraft(items: TaggedFile[]): AlbumDraft {
	const sorted = [...items].sort((a, b) => {
		const [x, y] = [a.tags, b.tags];
		return (x.disc ?? 1) - (y.disc ?? 1) || (x.number ?? 1e6) - (y.number ?? 1e6) || byName.compare(a.file.name, b.file.name);
	});
	const places = new Set(sorted.map(({ tags }) => `${tags.disc ?? 1}/${tags.number}`));
	const numbered = places.size === sorted.length && sorted.every(({ tags }) => tags.number);
	const nextNumber = new Map<number, number>();

	const credits = sorted.map(({ tags }) => {
		const { title, guests } = splitTitle(tags.title?.trim() ?? '');
		const { artists, guests: named } = creditsOf(tags.artists);
		return { title, ...creditsOf([formatCredits({ artists, guests: [...named, ...guests] })]) };
	});
	const tracks = sorted.map(({ file, tags }, index) => {
		const disc = tags.disc || 1;
		const number = numbered ? tags.number! : (nextNumber.get(disc) ?? 0) + 1;
		nextNumber.set(disc, number);
		const songTags = cleanTags([
			...(tags.genres ?? []).map((name) => ({ name, kind: 'genre' as const })),
			...(tags.moods ?? []).map((name) => ({ name, kind: 'mood' as const }))
		]);
		const { title, ...who } = credits[index];
		return {
			file, title: title || titleFromName(file.name), untitled: !title, artists: formatCredits(who), disc, number, unplaced: !numbered,
			lyrics: tags.lyrics ?? '', tags: songTags, length: tags.length, audio: tags.audio
		};
	});

	const album = sorted[0].tags.album?.trim();
	const named = sorted.find(({ tags }) => tags.albumArtists.length)?.tags.albumArtists;
	// Albums that name no artist belong to everyone on them. Only the file can call something a compilation.
	const { artists } = creditsOf(named ?? credits.flatMap((song) => song.artists));
	const compilation = sorted.some(({ tags }) => tags.compilation);
	const year = sorted.find(({ tags }) => tags.year)?.tags.year;
	return {
		loose: !album,
		title: album ?? '',
		artists: formatCredits({ artists, guests: [] }),
		year: year ? String(year) : '',
		kind: compilation ? 'compilation' : tracks.length === 1 ? 'single' : 'album',
		unsorted: !compilation,
		cover: sorted.find(({ tags }) => tags.cover)?.tags.cover,
		tracks
	};
}
