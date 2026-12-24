type Named = { name: string }[];

export const names = (artists: Named) => artists.map((artist) => artist.name).join(', ');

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
