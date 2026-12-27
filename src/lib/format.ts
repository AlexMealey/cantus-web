type Named = { name: string; guest?: boolean }[];

const list = (artists: Named) => artists.map((artist) => artist.name).join(', ');

/** What stands before an artist in a list. Guests come last. */
export function before(artists: Named, index: number) {
	if (artists[index].guest && !artists[index - 1]?.guest) return index ? ' feat. ' : 'feat. ';
	return index ? ', ' : '';
}

/** "Ana, Ben feat. Cleo" */
export const names = (artists: Named) => artists.map((artist, index) => before(artists, index) + artist.name).join('');

/** For small cards: "Ana, Ben and 3 more" */
export const fewNames = (artists: Named) =>
	artists.length > 3 ? `${list(artists.slice(0, 2))} and ${artists.length - 2} more` : names(artists);

/** 3725 seconds become "1:02:05". */
export function clock(seconds: number): string {
	const whole = Math.max(0, Math.floor(seconds || 0));
	const [hours, minutes, rest] = [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, whole % 60];
	const pad = (n: number) => String(n).padStart(2, '0');
	return hours ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`;
}

export const count = (n: number, thing: string) => `${n} ${thing}${n === 1 ? '' : 's'}`;

/** For whole albums and playlists, where seconds do not matter. */
export function length(seconds: number): string {
	const minutes = Math.round(seconds / 60);
	if (minutes < 60) return `${Math.max(1, minutes)} min`;
	return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

export const kinds = { album: 'Album', ep: 'EP', single: 'Single', compilation: 'Compilation' } as const;

export function size(bytes: number): string {
	const megabytes = Math.max(0.1, bytes / 1e6);
	return megabytes < 1000 ? `${megabytes.toFixed(megabytes < 10 ? 1 : 0)} MB` : `${(megabytes / 1000).toFixed(1)} GB`;
}

const formats: Record<string, string> = { opus: 'Opus' };

type Audio = { format: string; bit_depth?: number | null; sample_rate: number; bitrate: number };

export const quality = ({ format, bit_depth, sample_rate, bitrate }: Audio) =>
	format === 'flac' ? `FLAC ${bit_depth}/${sample_rate / 1000}` : `${formats[format] ?? format.toUpperCase()} ${bitrate}`;
