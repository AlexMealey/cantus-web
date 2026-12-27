export type Rgb = [number, number, number];

const parse = (hex: string): Rgb => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Rgb;
export const toHex = (rgb: Rgb) => '#' + rgb.map((part) => Math.round(part).toString(16).padStart(2, '0')).join('');

function luminance(rgb: Rgb): number {
	const [r, g, b] = rgb.map((part) => {
		const value = part / 255;
		return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
	const [low, high] = [luminance(parse(a)), luminance(parse(b))].sort((x, y) => x - y);
	return (high + 0.05) / (low + 0.05);
}

/** The lightest background that accent-coloured text sits on (`--raised`). */
const BACKGROUND = '#2b2b39';

/** Hue in degrees, then saturation and brightness from 0 to 1 */
export type Hsv = [number, number, number];

export function toHsv(hex: string): Hsv {
	const [r, g, b] = parse(hex).map((part) => part / 255);
	const max = Math.max(r, g, b);
	const range = max - Math.min(r, g, b);
	if (!range) return [0, 0, max];
	const sector = max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
	return [sector * 60, range / max, max];
}

export function fromHsv([hue, saturation, brightness]: Hsv): string {
	const part = (from: number) => {
		const at = (from + hue / 60) % 6;
		return 255 * brightness * (1 - saturation * Math.max(0, Math.min(at, 4 - at, 1)));
	};
	return toHex([part(5), part(3), part(1)]);
}

/** The colour someone typed, with or without #. Three digits only count if `short` ones do. */
export function hexIn(text: string, short = false): string | undefined {
	const digits = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(text.trim())?.[1].toLowerCase();
	if (!digits || (digits.length === 3 && !short)) return;
	return '#' + (digits.length === 3 ? digits.replace(/./g, '$&$&') : digits);
}

/** Mixes `share` of `other` into a colour. */
export function mix(hex: string, other: string, share: number): string {
	const to = parse(other);
	return toHex(parse(hex).map((part, at) => part + (to[at] - part) * share) as Rgb);
}

/** The first mix with `other` that stands out enough from the background. */
function until(hex: string, other: string, background: string, wanted: number): string {
	for (let share = 0; share < 1; share += 0.05) {
		const colour = mix(hex, other, share);
		if (contrast(colour, background) >= wanted) return colour;
	}
	return other;
}

/** Lightens a colour just enough to read as text. Dark text on top of it then works too. */
export const readable = (hex: string): string => until(hex, '#ffffff', BACKGROUND, 4.5);

/** Darkens a colour just enough for a shape to stand out from a light background. Words need a contrast of 4.5. */
export const darkened = (hex: string, background: string, wanted = 3): string => until(hex, '#000000', background, wanted);

/** The most striking colours in RGBA pixels, at most `count`. A grey picture has none. */
export function palette(pixels: Uint8ClampedArray, count: number): string[] {
	const hues = Array.from({ length: 12 }, () => ({ weight: 0, sum: [0, 0, 0] as Rgb }));
	for (let i = 0; i < pixels.length; i += 4) {
		const rgb: Rgb = [pixels[i], pixels[i + 1], pixels[i + 2]];
		const [r, g, b] = rgb;
		const max = Math.max(...rgb);
		const range = max - Math.min(...rgb);
		if (range < 30) continue; // Nearly grey.
		const sector = max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
		const hue = hues[Math.floor(sector * 2) % 12];
		const weight = (range / 255) ** 2;
		hue.weight += weight;
		rgb.forEach((part, at) => (hue.sum[at] += part * weight));
	}
	// A few coloured specks do not describe a black-and-white cover.
	const real = hues.filter(({ weight }) => weight >= (pixels.length / 4) * 0.005);
	const best = real.sort((a, b) => b.weight - a.weight).slice(0, count);
	return best.map(({ weight, sum }) => toHex(sum.map((part) => part / weight) as Rgb));
}

export const striking = (pixels: Uint8ClampedArray): string | undefined => palette(pixels, 1)[0];

/** A small version of a picture as RGBA pixels, enough to find its colours. */
export async function pixelsOf(url: string): Promise<Uint8ClampedArray> {
	const response = await fetch(url);
	if (!response.ok) throw new Error('The picture cannot be loaded.');
	const size = 32;
	const bitmap = await createImageBitmap(await response.blob());
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = size;
	const context = canvas.getContext('2d')!;
	context.drawImage(bitmap, 0, 0, size, size);
	bitmap.close();
	return context.getImageData(0, 0, size, size).data;
}
