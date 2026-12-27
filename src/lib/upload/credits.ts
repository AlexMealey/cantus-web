/** Who made a song, and who is only featured on it */
export type Credits = { artists: string[]; guests: string[] };

const FEATURED = String.raw`(?:feat\.?|ft\.?|featuring)`;
const inName = new RegExp(String.raw`\s*[([]?(?<=[\s([])${FEATURED}\s+`, 'i');
const inBrackets = new RegExp(String.raw`\s*(?:\(\s*${FEATURED}\s+([^()]+)\)|\[\s*${FEATURED}\s+([^[\]]+)\])`, 'i');
// Without brackets, "feat" can be a word of the title.
const atEnd = /\s+(?:-\s+)?(?:feat\.|ft\.|featuring)\s+(.+?)(?=\s*[([]|\s+-\s|$)/i;

const cut = (text: string) => text.split(';').map((name) => name.trim()).filter(Boolean);
const key = (name: string) => name.toLowerCase();

/** Each name once. Someone who is both counts as a main artist. */
function tidy({ artists, guests }: Credits): Credits {
	const seen = new Set<string>();
	const once = (names: string[]) => names.filter((name) => !seen.has(key(name)) && seen.add(key(name)));
	return { artists: once(artists), guests: once(guests) };
}

/** Takes "Ana feat. Ben" apart. */
function parts(name: string): Credits {
	const [first, ...rest] = name.split(inName);
	if (!first.trim() || !rest.length) return { artists: cut(name), guests: [] };
	const closed = /[([]\s*(?:feat|ft)/i.test(name);
	return { artists: cut(first), guests: rest.flatMap((guest) => cut(closed ? guest.replace(/[)\]]\s*$/, '') : guest)) };
}

/** Reads the names in a file. Every one of them can have guests of its own. */
export function creditsOf(names: string[]): Credits {
	const all = names.map(parts);
	return tidy({ artists: all.flatMap(({ artists }) => artists), guests: all.flatMap(({ guests }) => guests) });
}

/**
 * Reads what people type: "Ana; Ben feat. Cleo; Dan". Names can contain commas and "&", so only a semicolon
 * separates them, and everyone after "feat." is a guest.
 */
export const parseCredits = (text: string): Credits => tidy(parts(text));

export const formatCredits = ({ artists, guests }: Credits) =>
	artists.join('; ') + (guests.length ? `${artists.length ? ' ' : ''}feat. ${guests.join('; ')}` : '');

/** Takes the guests out of a title: "Song (feat. Ben) [Remix]" becomes "Song [Remix]" and Ben. */
export function splitTitle(title: string): { title: string; guests: string[] } {
	const found = inBrackets.exec(title) ?? atEnd.exec(title);
	const rest = found && (title.slice(0, found.index) + title.slice(found.index + found[0].length)).trim();
	if (!rest) return { title, guests: [] };
	return { title: rest, guests: cut(found[1] ?? found[2]) };
}

/** Changes names wherever they appear, for example one joint name into two. */
export function renamed(credits: Credits, names: Map<string, string[]>): Credits {
	const change = (list: string[]) => list.flatMap((name) => names.get(name) ?? [name]);
	return tidy({ artists: change(credits.artists), guests: change(credits.guests) });
}

const plain = (text: string) => text.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const separator = /(?:,\s+(?:and\s+|&\s+)?|\s+(?:&|x|×|and|vs\.?|\/|\+)\s+)/i;

/** The artists that a joint name stands for, if MusicBrainz lists every one of them separately. */
export function confirmedSplit(name: string, listed: string[]): string[] | undefined {
	const known = new Map(listed.map((artist) => [plain(artist), artist]));
	if (known.has(plain(name))) return;
	const pieces = name.split(separator).filter((piece) => piece.trim());
	if (pieces.length < 2) return;
	// An artist can have a separator in the name, so longer pieces are tried first.
	const found: string[] = [];
	for (let from = 0; from < pieces.length; ) {
		let to = pieces.length;
		while (to > from && !known.has(plain(pieces.slice(from, to).join(' ')))) to--;
		if (to === from) return;
		found.push(known.get(plain(pieces.slice(from, to).join(' ')))!);
		from = to;
	}
	return found.length > 1 ? found : undefined;
}
