// The made-up music in the README's pictures.

type Pattern = 'hills' | 'sun' | 'leaves' | 'rings' | 'bars';
export type Album = { title: string; artist: string; year: number; genre: string; cover: [Pattern, string, string, string]; songs: [string, number][] };

export const LYRICS = `[00:00.00]The harbour lets the evening go
[00:12.00]A paper moon on borrowed string
[00:24.00]We count the boats we used to know
[00:36.00]And hum the parts we cannot sing
[00:48.00]Slow tide, carry me over
[01:00.00]Past every light along the shore
[01:12.00]Slow tide, a little closer
[01:24.00]I am not waiting any more
[01:36.00]The lanterns lean, the water glows
[01:48.00]The wind has nothing left to say
[02:00.00]And somewhere out where no one goes
[02:12.00]The night is folding into day`;

// The first one is added last, so it is the newest.
export const ALBUMS: Album[] = [
	{
		title: 'Paper Lanterns', artist: 'Mira Vale', year: 2024, genre: 'Dream pop', cover: ['hills', '#2a0f5c', '#c23b5e', '#f7ae67'],
		songs: [['Harbour Lights', 268], ['Paper Lanterns', 186], ['Slow Tide', 233], ['Northbound', 252], ['Glass Weather', 201], ['Every Window', 224], ['Kite Season', 230], ['Home by Morning', 246]]
	},
	{ title: 'Saltwater Radio', artist: 'The Pale Coast', year: 2023, genre: 'Indie', cover: ['sun', '#143560', '#3f8fdc', '#f3d68d'], songs: [['Long Wave', 214], ['Pier Nine', 187]] },
	{ title: 'Fig Tree', artist: 'Oren Lisk', year: 2022, genre: 'Folk', cover: ['leaves', '#234a28', '#649c48', '#ebe4c9'], songs: [['Fig Tree', 205], ['Garden Wall', 241]] },
	{ title: 'Small Weather', artist: 'Ana Corvin', year: 2025, genre: 'Ambient', cover: ['rings', '#4b4562', '#8cc49d', '#f4cd87'], songs: [['Light Rain', 312], ['Small Weather', 198]] },
	{ title: 'Low Orbit', artist: 'Kestrel & June', year: 2024, genre: 'Electronic', cover: ['rings', '#08283a', '#20a8b0', '#d3f7bd'], songs: [['Low Orbit', 276], ['Apogee', 219]] },
	{ title: 'Night Bus', artist: 'Dovetail', year: 2025, genre: 'Electronic', cover: ['bars', '#1c0a36', '#7d2bcb', '#ff9a5c'], songs: [['Last Stop', 194], ['Night Bus', 257]] },
	{ title: 'Tangerine Static', artist: 'Velvet Relay', year: 2021, genre: 'Indie', cover: ['sun', '#5e1140', '#f7852f', '#ffe2b4'], songs: [['Tangerine', 209]] },
	{ title: 'Copper Hours', artist: 'Hollow Pine', year: 2020, genre: 'Folk', cover: ['hills', '#2e1204', '#a65a17', '#f0cc80'], songs: [['Copper Hours', 263]] }
];

const range = (length: number) => Array.from({ length }, (_, index) => index);

const patterns: Record<Pattern, (from: string, to: string, ink: string) => string> = {
	hills: (_from, _to, ink) =>
		`<circle cx="285" cy="100" r="41" fill="${ink}"/>` +
		range(6).map((i) => `<path d="M0 ${200 + i * 42}C70 ${130 + i * 42} 130 ${130 + i * 42} 200 ${190 + i * 42}S340 ${250 + i * 38} 400 ${190 + i * 42}V400H0Z" fill="${ink}" fill-opacity=".3"/>`).join(''),
	sun: (from, _to, ink) =>
		`<circle cx="200" cy="192" r="110" fill="${ink}"/>` + range(7).map((i) => `<rect y="${200 + i * 30}" width="400" height="${6 + i * 4}" fill="${from}"/>`).join(''),
	leaves: (from, to, ink) =>
		range(16).map((i) => {
			const [x, y] = [(i % 4) * 100, Math.floor(i / 4) * 100];
			const [fill, opacity] = [[ink, 1], [to, 1], [ink, 0.55], [from, 1], [ink, 0.75]][(i * 7 + Math.floor(i / 4)) % 5];
			const shape = i % 3 ? `M${x} ${y}h100a100 100 0 0 1-100 100Z` : `M${x} ${y}a100 100 0 0 0 100 100V${y}Z`;
			return `<path d="${shape}" fill="${fill}" fill-opacity="${opacity}"/>`;
		}).join(''),
	rings: (_from, _to, ink) =>
		`<g fill="none" stroke="${ink}">${range(8).map((i) => `<circle cx="240" cy="220" r="${22 + i * 35}" stroke-width="${10 - i}" stroke-opacity="${1 - i * 0.1}"/>`).join('')}</g><circle cx="100" cy="220" r="18" fill="${ink}"/>`,
	bars: (_from, _to, ink) =>
		range(12).map((i) => {
			const height = 90 + ((i * 137) % 250);
			return `<rect x="${17 + i * 32}" y="${200 - height / 2}" width="16" height="${height}" rx="8" fill="${ink}" fill-opacity="${i % 3 ? 1 : 0.55}"/>`;
		}).join('')
};

export const coverOf = ({ cover: [pattern, from, to, ink] }: Album) =>
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="800" height="800">' +
	`<defs><linearGradient id="g" x2=".6" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>` +
	`<rect width="400" height="400" fill="url(#g)"/>${patterns[pattern](from, to, ink)}</svg>`;
