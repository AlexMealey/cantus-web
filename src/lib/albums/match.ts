type Place = { disc: number; number: number; title: string };

const plain = (title: string) =>
	title.normalize('NFKD').toLowerCase().replace(/\p{M}|[^\p{L}\p{N}]/gu, '');

/**
 * Finds the entry of a looked-up album for each of someone's songs: by title, then by place, and if just as
 * many remain on both sides, in order. Songs without one get `undefined`.
 */
export function matchTracks<T extends Place>(mine: Place[], found: T[]): (T | undefined)[] {
	const left = [...found];
	const result: (T | undefined)[] = mine.map(() => undefined);
	const take = (fits: (song: Place, entry: T) => boolean) => {
		for (const [index, song] of mine.entries()) {
			if (result[index]) continue;
			const entry = left.findIndex((candidate) => fits(song, candidate));
			if (entry >= 0) result[index] = left.splice(entry, 1)[0];
		}
	};
	take((song, entry) => song.disc === entry.disc && song.number === entry.number && plain(song.title) === plain(entry.title));
	take((song, entry) => plain(song.title) !== '' && plain(song.title) === plain(entry.title));
	take((song, entry) => song.disc === entry.disc && song.number === entry.number);
	if (left.length === result.filter((entry) => !entry).length) take(() => true);
	return result;
}
