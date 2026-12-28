import type { Schemas } from './api/client';
import { names } from './format';

export type NewTag = { name: string; kind: Schemas['TagKind'] };

export const kindNames: Record<NewTag['kind'], string> = { genre: 'Genre', mood: 'Mood', other: 'Other' };

/** "Hip-Hop" and "hip hop" are the same tag, as on the server. */
export const tagKey = (name: string) => name.toLowerCase().replace(/[-_\s]+/g, ' ').trim();

/** Tidies names and leaves out repeated and impossible ones. The server takes up to 30 for a song. */
export function cleanTags(tags: NewTag[]): NewTag[] {
	const found = new Map<string, NewTag>();
	for (const { name, kind } of tags) {
		const tidy = name.replace(/\s+/g, ' ').trim();
		const key = tagKey(tidy);
		if (key && [...tidy].length <= 60 && !found.has(key)) found.set(key, { name: tidy, kind });
	}
	return [...found.values()].slice(0, 30);
}

export const hasTag = (tags: NewTag[], name: string) => tags.some((tag) => tagKey(tag.name) === tagKey(name));

type Tagged = { tags: NewTag[] };

/** The tags that all of these songs have */
export const sharedTags = (songs: Tagged[]) =>
	(songs[0]?.tags ?? []).filter(({ name }) => songs.every((song) => hasTag(song.tags, name)));

/** Changes the tags that all songs share. The others stay as they are. */
export function shareTags(songs: Tagged[], wanted: NewTag[]) {
	const gone = sharedTags(songs).filter(({ name }) => !hasTag(wanted, name));
	for (const song of songs) {
		song.tags = cleanTags([...song.tags.filter(({ name }) => !hasTag(gone, name)), ...wanted]);
	}
}

/** The tags that describe an album: those of at least half of its songs, the most common first */
export function commonTags(songs: { tags?: Schemas['Tag'][] }[]) {
	const counts = new Map<string, { tag: Schemas['Tag']; count: number }>();
	// Albums downloaded by an older version have no tags.
	for (const tag of songs.flatMap((song) => song.tags ?? [])) {
		counts.set(tag.id, { tag, count: (counts.get(tag.id)?.count ?? 0) + 1 });
	}
	const common = [...counts.values()].filter(({ count }) => count * 2 >= songs.length);
	return common.sort((a, b) => b.count - a.count).map(({ tag }) => tag).slice(0, 10);
}

/** How the tags of songs will change. What changes comes first. */
export function compareTags(songs: Tagged[], remove: NewTag[], add: NewTag[]) {
	const gone = new Map<string, string>();
	const fresh = new Map<string, string>();
	const kept = new Map<string, string>();
	for (const { tags } of songs) {
		for (const { name } of tags) (hasTag(remove, name) && !hasTag(add, name) ? gone : kept).set(tagKey(name), name);
		for (const { name } of add) if (!hasTag(tags, name)) fresh.set(tagKey(name), name);
	}
	for (const key of fresh.keys()) kept.delete(key);
	const list = (from: Map<string, string>, change?: 'gone' | 'new') => [...from.values()].map((name) => ({ name, change }));
	return [...list(gone, 'gone'), ...list(fresh, 'new'), ...list(kept)];
}

/** Sorts songs by the album they are shown with. Those without one come last, together. */
export function byAlbum(songs: Schemas['TaggedSong'][]) {
	const albums = new Map<string, Schemas['TaggedSong'][]>();
	for (const song of songs) {
		const id = song.album.loose ? '' : song.album.id;
		albums.set(id, [...(albums.get(id) ?? []), song]);
	}
	const loose = albums.get('');
	albums.delete('');
	const groups = [...albums].map(([id, songs]) => {
		const artists = new Set(songs.map((song) => names(song.artists.filter(({ guest }) => !guest))));
		const artist = artists.size === 1 ? [...artists][0] : 'Several artists';
		return { id, title: songs[0].album.title, artist, cover: songs[0].album.cover_id, songs };
	});
	if (loose) groups.push({ id: '', title: 'Songs without an album', artist: '', cover: undefined, songs: loose });
	return groups;
}
