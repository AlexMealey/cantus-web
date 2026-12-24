/** Everything is compared at this rate, so that the original one does not matter. */
export const RATE = 11025;
const WINDOW = 4096;
const HOP = 1024;
const BANDS = 33;
const LENGTH = 60;
/** Server-side limits are the same. */
const SHORTEST = 10;
export const LONGEST = 600;

const hann = Float32Array.from({ length: WINDOW }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WINDOW));
const cos = Float32Array.from({ length: WINDOW / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / WINDOW));
const sin = Float32Array.from({ length: WINDOW / 2 }, (_, i) => -Math.sin((2 * Math.PI * i) / WINDOW));
const reversed = Uint16Array.from({ length: WINDOW }, (_, i) => {
	let result = 0;
	for (let bit = 1; bit < WINDOW; bit <<= 1) result = (result << 1) | (i & bit ? 1 : 0);
	return result;
});
/** First bin of each pitch band, from 300 to 2000 Hz in equal musical steps. */
const edges = Array.from({ length: BANDS + 1 }, (_, i) => Math.round((300 * (2000 / 300) ** (i / BANDS) * WINDOW) / RATE));

/** Loudness of each band in one window. */
function bands(samples: Float32Array, start: number): Float32Array {
	const re = new Float32Array(WINDOW);
	const im = new Float32Array(WINDOW);
	for (let i = 0; i < WINDOW; i++) re[reversed[i]] = samples[start + i] * hann[i];
	for (let size = 2; size <= WINDOW; size *= 2) {
		const [half, step] = [size / 2, WINDOW / size];
		for (let block = 0; block < WINDOW; block += size) {
			for (let i = 0; i < half; i++) {
				const [a, b] = [block + i, block + i + half];
				const [c, s] = [cos[i * step], sin[i * step]];
				const [x, y] = [re[b] * c - im[b] * s, re[b] * s + im[b] * c];
				[re[b], im[b]] = [re[a] - x, im[a] - y];
				re[a] += x;
				im[a] += y;
			}
		}
	}
	return Float32Array.from({ length: BANDS }, (_, band) => {
		let sum = 0;
		for (let bin = edges[band]; bin < edges[band + 1]; bin++) sum += re[bin] ** 2 + im[bin] ** 2;
		return sum;
	});
}

const pause = () => new Promise((resolve) => setTimeout(resolve));

/**
 * One 32-bit number per tenth of a second: each bit says whether the difference between two neighbouring
 * bands grew. Encoding, volume and small noises rarely change that. Returns nothing for silence.
 * The server compares these, so any change here makes the stored ones useless.
 */
export async function fingerprint(samples: Float32Array): Promise<Uint32Array | undefined> {
	const seconds = samples.length / RATE;
	const start = Math.floor(Math.min(15, Math.max(0, (seconds - LENGTH) / 2)) * RATE);
	const end = Math.min(samples.length, start + LENGTH * RATE);
	const frames: number[] = [];
	let before: Float32Array | undefined;
	let silent = 0;
	for (let at = start; at + WINDOW <= end; at += HOP) {
		const now = bands(samples, at);
		if (now.every((energy) => energy < 1e-3)) silent++;
		if (before) {
			let bits = 0;
			for (let band = 0; band < 32; band++) {
				if (now[band] - now[band + 1] > before[band] - before[band + 1]) bits |= 1 << band;
			}
			frames.push(bits >>> 0);
		}
		before = now;
		if (frames.length % 16 === 0) await pause(); // Keeps the page responsive.
	}
	return frames.length < 60 || silent > frames.length / 2 ? undefined : Uint32Array.from(frames);
}

/** As the server expects it: little-endian numbers in base64. */
export function encode(frames: Uint32Array): string {
	const view = new DataView(new ArrayBuffer(frames.length * 4));
	frames.forEach((frame, i) => view.setUint32(i * 4, frame, true));
	return btoa(String.fromCharCode(...new Uint8Array(view.buffer)));
}

let queue: Promise<unknown> = Promise.resolve();

/**
 * Listens to a song on this device, one at a time because decoded music needs a lot of memory.
 * Empty if it is too short or long, silent, or in a format that this browser cannot play.
 */
export function listen(getSong: () => Promise<Blob>, seconds: number): Promise<string> {
	const work = async () => {
		if (seconds < SHORTEST || seconds > LONGEST) return '';
		const bytes = await (await getSong()).arrayBuffer();
		try {
			const audio = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(bytes);
			const mono = new Float32Array(audio.length);
			for (let channel = 0; channel < audio.numberOfChannels; channel++) {
				const samples = audio.getChannelData(channel);
				for (let i = 0; i < mono.length; i++) mono[i] += samples[i] / audio.numberOfChannels;
			}
			const frames = await fingerprint(mono);
			return frames ? encode(frames) : '';
		} catch {
			return '';
		}
	};
	const result = queue.then(work);
	queue = result.catch(() => {});
	return result;
}
