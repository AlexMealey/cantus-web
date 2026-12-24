export type Shape = 'record' | 'cropped' | 'cassette';
export type Colours = {
	/** Behind everything */
	tile: string;
	/** The brightest corner of the glow */
	glow: string;
	main: string;
	second: string;
	/** Small parts that stand out from the tile */
	ink: string;
};

export const DUSK: Colours = { tile: '#0d0b14', glow: '#ffe3dc', main: '#ff7d5c', second: '#6d5ce6', ink: '#ffe6cc' };
export const PAPER: Colours = { tile: '#f6ead9', glow: '#f3b14e', main: '#e4572e', second: '#8f2d4f', ink: '#22304a' };

const shapes: Record<Shape, (colours: Colours, glow: string, plain: boolean) => string> = {
	record: ({ tile, ink }, glow, plain) =>
		`<circle cx="50" cy="50" r="34" fill="${glow}"/>` +
		(plain
			? ''
			: `<g class="turns" style="transform-origin:50px 50px" fill="none" stroke="${tile}" stroke-width="2.4" stroke-linecap="round">` +
				'<path d="M50 23A27 27 0 0 1 77 50M50 30A20 20 0 0 1 70 50M50 77A27 27 0 0 1 23 50M50 70A20 20 0 0 1 30 50"/></g>') +
		`<circle cx="50" cy="50" r="11.5" fill="${tile}"/><circle cx="50" cy="50" r="4" fill="${ink}"/>`,
	cropped: ({ tile, main, second, ink }) =>
		[
			[62, second],
			[48, main],
			[33, ink],
			[17, tile],
			[5, main]
		]
			.map(([r, fill]) => `<circle class="pulses" style="transform-origin:74px 74px" cx="74" cy="74" r="${r}" fill="${fill}"/>`)
			.join(''),
	cassette: ({ tile, ink }, glow, plain) =>
		`<rect x="13" y="26" width="74" height="49" rx="13" fill="${ink}" fill-opacity=".17" stroke="${ink}" stroke-opacity=".2" stroke-width="1.5"/>` +
		`<rect x="22" y="36" width="56" height="23" rx="11.5" fill="${glow}"/>` +
		[35, 65]
			.map(
				(x) =>
					`<circle cx="${x}" cy="47.5" r="6.5" fill="${tile}"/>` +
					(plain ? '' : `<path class="turns" style="transform-origin:${x}px 47.5px" d="M${x} 43.7v7.6M${x - 3.8} 47.5h7.6" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/>`)
			)
			.join('') +
		`<rect x="37" y="65.5" width="26" height="4" rx="2" fill="${ink}"/>`
};

type Options = {
	/** Makes names inside the drawing unique on the page. */
	id: string;
	/** Without fine lines, for very small sizes */
	plain?: boolean;
	/** Fills the corners too, for systems that cut icons to their own shape. */
	square?: boolean;
};

/** The logo as an SVG. Colours must be hex colours: they become part of the markup. */
export function draw(shape: Shape, colours: Colours, { id, plain = false, square = false }: Options): string {
	const corners = square ? 0 : 24;
	return (
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
		`<defs><linearGradient id="${id}-glow" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${colours.glow}"/>` +
		`<stop offset=".45" stop-color="${colours.main}"/><stop offset="1" stop-color="${colours.second}"/></linearGradient>` +
		`<clipPath id="${id}-tile"><rect width="100" height="100" rx="${corners}"/></clipPath></defs>` +
		`<g clip-path="url(#${id}-tile)"><rect width="100" height="100" fill="${colours.tile}"/>` +
		shapes[shape](colours, `url(#${id}-glow)`, plain) +
		'</g></svg>'
	);
}
