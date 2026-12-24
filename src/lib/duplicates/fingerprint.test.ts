import { expect, it } from 'vitest';
import { encode, fingerprint, RATE } from './fingerprint';

function random(seed: number) {
	return () => {
		seed = (seed * 1664525 + 1013904223) % 4294967296;
		return seed / 4294967296;
	};
}

/** Made-up music: chords of decaying notes that change a few times per second. */
function song(seed: number, seconds = 40): Float32Array {
	const next = random(seed);
	const samples = new Float32Array(seconds * RATE);
	for (let start = 0; start < seconds; start += 0.15 + next() * 0.3) {
		const pitch = 110 * 2 ** (Math.floor(next() * 36) / 12);
		const loud = 0.05 + next() * 0.1;
		const from = Math.floor(start * RATE);
		for (let i = 0; i < RATE && from + i < samples.length; i++) {
			const t = i / RATE;
			for (let overtone = 1; overtone < 6; overtone++)
				samples[from + i] += (loud / overtone) * Math.exp(-4 * t) * Math.sin(2 * Math.PI * pitch * overtone * t);
		}
	}
	return samples;
}

/** Best share of equal bits, as the server computes it. */
function similarity(a: Uint32Array, b: Uint32Array): number {
	const at = (x: Uint32Array, y: Uint32Array) => {
		const length = Math.min(x.length, y.length);
		let different = 0;
		for (let i = 0; i < length; i++) for (let bits = x[i] ^ y[i]; bits; bits &= bits - 1) different++;
		return 1 - different / length / 32;
	};
	let best = 0;
	for (let shift = 0; shift < 54; shift++) best = Math.max(best, at(a.subarray(shift), b), at(a, b.subarray(shift)));
	return best;
}

it('recognises a quieter, noisier copy that starts later', async () => {
	const original = song(1);
	const next = random(7);
	// Half a hop off, which is the worst case, plus noise, less volume and duller treble.
	const copy = original.slice(20 * 1024 + 512).map((sample) => sample * 0.6 + (next() - 0.5) * 0.02);
	for (let i = 1; i < copy.length; i++) copy[i] = 0.6 * copy[i] + 0.4 * copy[i - 1];
	const [a, b] = [(await fingerprint(original))!, (await fingerprint(copy))!];
	const others = await Promise.all([2, 3, 4, 5].map(async (seed) => similarity(a, (await fingerprint(song(seed)))!)));
	expect(similarity(a, b)).toBeGreaterThan(0.76);
	expect(Math.max(...others)).toBeLessThan(0.66);
});

it('says nothing about silence and very short songs', async () => {
	expect(await fingerprint(new Float32Array(20 * RATE))).toBeUndefined();
	expect(await fingerprint(song(1, 5))).toBeUndefined();
});

it('is written like the server reads it', () => {
	expect(encode(Uint32Array.of(1, 0xff000000))).toBe('AQAAAAAAAP8=');
});
