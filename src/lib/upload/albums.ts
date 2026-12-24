import { cleanTags, type NewTag } from '../tags';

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
};
export type TaggedFile = { file: File; tags: Tags };
export type Kind = 'album' | 'ep' | 'single' | 'compilation';
export type AlbumDraft = {
	title: string;
	artists: string;
	year: string;
	kind: Kind;
	cover?: Blob;
	tracks: { file: File; title: string; artists: string; disc: number; number: number; lyrics: string; tags: NewTag[] }[];
};

/** Names can contain commas and "&", so only a semicolon separates artists. */
export const joinArtists = (names: string[]) => names.join('; ');
export const splitArtists = (text: string) => text.split(';').map((name) => name.trim()).filter(Boolean);

const folderOf = (file: File) => file.webkitRelativePath.split('/').slice(0, -1).join('/');
const same = (names: string[]) => names.join('\n').toLowerCase();

/** "03 - Song.flac" becomes "Song". */
const titleFromName = (name: string) =>
	name.replace(/\.[^.]+$/, '').replace(/^\d{1,3}(\s*[-._]\s*|\s+)(?=\S)/, '').trim() || name;

/** Sorts files into albums by their tags, or by folder where tags are missing. */
export function groupIntoAlbums(files: TaggedFile[]): AlbumDraft[] {
	const groups = new Map<string, TaggedFile[]>();
	for (const item of files) {
		const { album, albumArtists } = item.tags;
		const folder = folderOf(item.file);
		// Discs of one album are often in separate folders, so tags win over folders.
		const key = album ? `album\n${album.toLowerCase()}\n${same(albumArtists) || folder}` : `folder\n${folder}`;
		groups.set(key, [...(groups.get(key) ?? []), item]);
	}
	return [...groups.values()].map(toDraft);
}

function toDraft(items: TaggedFile[]): AlbumDraft {
	const order = new Intl.Collator(undefined, { numeric: true });
	const sorted = [...items].sort((a, b) => {
		const [x, y] = [a.tags, b.tags];
		return (x.disc ?? 1) - (y.disc ?? 1) || (x.number ?? 1e6) - (y.number ?? 1e6) || order.compare(a.file.name, b.file.name);
	});
	const places = new Set(sorted.map(({ tags }) => `${tags.disc ?? 1}/${tags.number}`));
	const numbered = places.size === sorted.length && sorted.every(({ tags }) => tags.number);
	const nextNumber = new Map<number, number>();

	const tracks = sorted.map(({ file, tags }) => {
		const disc = tags.disc || 1;
		const number = numbered ? tags.number! : (nextNumber.get(disc) ?? 0) + 1;
		nextNumber.set(disc, number);
		const songTags = cleanTags([
			...(tags.genres ?? []).map((name) => ({ name, kind: 'genre' as const })),
			...(tags.moods ?? []).map((name) => ({ name, kind: 'mood' as const }))
		]);
		return {
			file, title: tags.title || titleFromName(file.name), artists: joinArtists(tags.artists), disc, number,
			lyrics: tags.lyrics ?? '', tags: songTags
		};
	});

	const first = sorted[0].tags;
	const oneArtist = sorted.every(({ tags }) => same(tags.artists) === same(first.artists));
	const albumArtists = sorted.find(({ tags }) => tags.albumArtists.length)?.tags.albumArtists;
	const compilation = sorted.some(({ tags }) => tags.compilation) || (!albumArtists && !oneArtist);
	const year = sorted.find(({ tags }) => tags.year)?.tags.year;
	return {
		title: first.album || (tracks.length === 1 ? tracks[0].title : folderOf(sorted[0].file).split('/').pop()) || '',
		artists: joinArtists(albumArtists ?? (oneArtist ? first.artists : ['Various Artists'])),
		year: year ? String(year) : '',
		kind: compilation ? 'compilation' : tracks.length === 1 ? 'single' : 'album',
		cover: sorted.find(({ tags }) => tags.cover)?.tags.cover,
		tracks
	};
}
