type Named = { name: string }[];

export const names = (artists: Named) => artists.map((artist) => artist.name).join(', ');

/** 3725 seconds become "1:02:05". */
export function clock(seconds: number): string {
	const whole = Math.max(0, Math.floor(seconds || 0));
	const [hours, minutes, rest] = [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, whole % 60];
	const pad = (n: number) => String(n).padStart(2, '0');
	return hours ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`;
}

export const kinds = { album: 'Album', ep: 'EP', single: 'Single', compilation: 'Compilation' } as const;
